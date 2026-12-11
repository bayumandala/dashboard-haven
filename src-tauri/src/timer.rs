use serde::Deserialize;
use serde_json::json;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TimerSyncPayload {
    pub status: String,
    pub session_id: Option<String>,
    pub end_ms: Option<i64>,
    #[allow(dead_code)]
    pub remaining_ms: Option<i64>,
    pub label: String,
}

#[derive(Default)]
pub struct TimerInner {
    pub payload: Option<TimerSyncPayload>,
    pub fired_for: Option<String>,
}

#[derive(Default)]
pub struct TimerState(pub Mutex<TimerInner>);

#[tauri::command]
pub fn timer_sync(
    state: State<'_, TimerState>,
    payload: TimerSyncPayload,
) -> Result<(), String> {
    let mut inner = state
        .0
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    inner.payload = Some(payload);
    Ok(())
}

#[allow(dead_code)]
fn format_mmss(ms: i64) -> String {
    let total_ms = ms.max(0) as u64;
    let total_seconds = total_ms.div_ceil(1000);
    format!("{:02}:{:02}", total_seconds / 60, total_seconds % 60)
}

#[allow(dead_code)]
fn truncate_label(label: &str) -> String {
    if label.chars().count() > 60 {
        let truncated: String = label.chars().take(60).collect();
        format!("{truncated}…")
    } else {
        label.to_string()
    }
}

#[allow(dead_code)]
pub fn tooltip_text(p: Option<&TimerSyncPayload>, now_ms: i64) -> String {
    let Some(p) = p else {
        return "Haven — Siap".to_string();
    };
    let label = truncate_label(&p.label);
    match p.status.as_str() {
        "running" => {
            let remaining = match (p.end_ms, p.remaining_ms) {
                (Some(end), _) => (end - now_ms).max(0),
                (None, Some(rem)) => rem.max(0),
                (None, None) => 0,
            };
            if label.is_empty() {
                format!("Haven — Fokus: {}", format_mmss(remaining))
            } else {
                format!("Haven — Fokus: {} ({label})", format_mmss(remaining))
            }
        }
        "paused" => {
            let remaining = p.remaining_ms.unwrap_or(0).max(0);
            if label.is_empty() {
                format!("Haven — Jeda: {}", format_mmss(remaining))
            } else {
                format!("Haven — Jeda: {} ({label})", format_mmss(remaining))
            }
        }
        _ => "Haven — Siap".to_string(),
    }
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn spawn_ticker(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last_tooltip: Option<(String, String)> = None;
        loop {
            std::thread::sleep(Duration::from_millis(500));
            let now = now_ms();
            let (fired, tray_update) = {
                let state = app.state::<TimerState>();
                let mut inner = state
                    .0
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                let current = match &inner.payload {
                    Some(payload) => {
                        (tooltip_text(Some(payload), now), payload.status.clone())
                    }
                    None => (tooltip_text(None, now), "idle".to_string()),
                };
                let tray_update = if last_tooltip.as_ref() == Some(&current) {
                    None
                } else {
                    last_tooltip = Some(current.clone());
                    Some(current)
                };
                let fired = match &inner.payload {
                    Some(payload) if payload.status == "running" => {
                        match (payload.end_ms, &payload.session_id) {
                            (Some(end_ms), Some(session_id))
                                if now >= end_ms
                                    && inner.fired_for.as_deref()
                                        != Some(session_id.as_str()) =>
                            {
                                let session_id = session_id.clone();
                                let label = payload.label.clone();
                                inner.fired_for = Some(session_id.clone());
                                Some((session_id, label))
                            }
                            _ => None,
                        }
                    }
                    _ => None,
                };
                (fired, tray_update)
            };
            if let Some((tooltip, status)) = tray_update {
                crate::tray::update(&app, &tooltip, &status);
            }
            if let Some((session_id, label)) = fired {
                let _ = app
                    .notification()
                    .builder()
                    .title("Sesi fokus selesai")
                    .body(format!("{label} — waktunya istirahat sejenak"))
                    .show();
                let _ = app.emit("timer://finished", json!({ "sessionId": session_id }));
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn payload(status: &str, label: &str, end_ms: Option<i64>, remaining_ms: Option<i64>) -> TimerSyncPayload {
        TimerSyncPayload {
            status: status.to_string(),
            session_id: Some("session-1".to_string()),
            end_ms,
            remaining_ms,
            label: label.to_string(),
        }
    }

    #[test]
    fn tooltip_none_is_ready() {
        assert_eq!(tooltip_text(None, 0), "Haven — Siap");
    }

    #[test]
    fn tooltip_running_formats_remaining() {
        let p = payload("running", "Finalisasi data", Some(1_122_000), None);
        assert_eq!(
            tooltip_text(Some(&p), 0),
            "Haven — Fokus: 18:42 (Finalisasi data)"
        );
    }

    #[test]
    fn tooltip_truncates_long_label_to_60() {
        let long = "a".repeat(100);
        let p = payload("running", &long, Some(1_122_000), None);
        let expected = format!("Haven — Fokus: 18:42 ({}…)", "a".repeat(60));
        assert_eq!(tooltip_text(Some(&p), 0), expected);
    }

    #[test]
    fn tooltip_paused_formats_jeda() {
        let p = payload("paused", "Finalisasi data", None, Some(1_122_000));
        assert_eq!(
            tooltip_text(Some(&p), 0),
            "Haven — Jeda: 18:42 (Finalisasi data)"
        );
    }
}
