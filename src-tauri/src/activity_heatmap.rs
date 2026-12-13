use serde::Serialize;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool, SqliteRow};
use sqlx::Row;
use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crate::opencode_stats;

const HEATMAP_WINDOW_DAYS: u32 = 371;
const MAX_JSON_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityHeatmapDay {
    pub date: String,
    pub opencode_messages: i64,
    pub opencode_tokens: i64,
    pub opencode_cost: f64,
    pub haven_tasks: i64,
    pub agy_steps: i64,
    pub agy_fallback_used: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityHeatmapResponse {
    pub days: Vec<ActivityHeatmapDay>,
    pub agy_source: String,
    pub opencode_status: String,
    pub projects_scanned: usize,
    pub updated_at: String,
}

fn now_epoch_sec() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = y - if m <= 2 { 1 } else { 0 };
    let era = y.div_euclid(400);
    let yoe = y.rem_euclid(400);
    let m = m as i64;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let mut y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    if m <= 2 {
        y += 1;
    }
    (y, m, d)
}

fn parse_iso_to_epoch_sec(raw: &str) -> Option<i64> {
    let s = raw.trim();
    if !s.is_ascii() {
        return None;
    }
    if s.len() < 19 {
        return None;
    }
    let bytes = s.as_bytes();
    if bytes[4] != b'-'
        || bytes[7] != b'-'
        || (bytes[10] != b'T' && bytes[10] != b' ')
        || bytes[13] != b':'
        || bytes[16] != b':'
    {
        return None;
    }
    let year: i64 = s[0..4].parse().ok()?;
    let month: u32 = s[5..7].parse().ok()?;
    let day: u32 = s[8..10].parse().ok()?;
    let hour: i64 = s[11..13].parse().ok()?;
    let minute: i64 = s[14..16].parse().ok()?;
    let second: i64 = s[17..19].parse().ok()?;
    if !(1..=12).contains(&month)
        || !(1..=31).contains(&day)
        || !(0..=23).contains(&hour)
        || !(0..=59).contains(&minute)
        || !(0..=60).contains(&second)
    {
        return None;
    }

    let mut rest = &s[19..];
    if let Some(after_dot) = rest.strip_prefix('.') {
        let digits = after_dot.bytes().take_while(|b| b.is_ascii_digit()).count();
        rest = &after_dot[digits..];
    }

    let tz_offset_sec: i64 = if rest.is_empty() || rest == "Z" || rest == "z" {
        0
    } else if rest.len() >= 5 && (rest.starts_with('+') || rest.starts_with('-')) {
        let sign: i64 = if rest.starts_with('-') { -1 } else { 1 };
        let tz_h: i64 = rest[1..3].parse().ok()?;
        let tz_m: i64 = if rest.len() >= 6 && rest.as_bytes()[3] == b':' {
            rest[4..6].parse().ok()?
        } else {
            rest[3..5].parse().ok()?
        };
        if !(0..=23).contains(&tz_h) || !(0..=59).contains(&tz_m) {
            return None;
        }
        sign * (tz_h * 3600 + tz_m * 60)
    } else {
        return None;
    };

    let days = days_from_civil(year, month, day);
    Some(days * 86_400 + hour * 3600 + minute * 60 + second - tz_offset_sec)
}

fn format_iso_utc(epoch: i64) -> String {
    let days = epoch.div_euclid(86_400);
    let secs = epoch.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        y,
        m,
        d,
        secs / 3600,
        (secs % 3600) / 60,
        secs % 60
    )
}

fn iso_to_local_date(raw: &str, local_offset_sec: i64) -> Option<String> {
    let epoch = parse_iso_to_epoch_sec(raw)?;
    let days = (epoch + local_offset_sec).div_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    Some(format!("{y:04}-{m:02}-{d:02}"))
}

fn env_path_buf(var: &str) -> Option<PathBuf> {
    std::env::var_os(var)
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
}

fn default_brain_dir() -> Option<PathBuf> {
    env_path_buf("USERPROFILE").or_else(|| env_path_buf("HOME")).map(|base| {
        base.join(".gemini")
            .join("antigravity")
            .join("brain")
    })
}

fn row_i64(row: &SqliteRow, idx: usize) -> i64 {
    row.try_get::<i64, _>(idx)
        .or_else(|_| row.try_get::<f64, _>(idx).map(|v| v as i64))
        .unwrap_or(0)
}

fn row_f64(row: &SqliteRow, idx: usize) -> f64 {
    row.try_get::<f64, _>(idx)
        .or_else(|_| row.try_get::<i64, _>(idx).map(|v| v as f64))
        .unwrap_or(0.0)
}

async fn ensure_schema(conn: &SqlitePool) -> Result<(), String> {
    sqlx::raw_sql(
        "PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; \
         CREATE TABLE IF NOT EXISTS agent_activity_daily (\
           date TEXT PRIMARY KEY, \
           opencode_messages INTEGER NOT NULL DEFAULT 0 CHECK (opencode_messages >= 0), \
           opencode_tokens INTEGER NOT NULL DEFAULT 0 CHECK (opencode_tokens >= 0), \
           opencode_cost REAL NOT NULL DEFAULT 0 CHECK (opencode_cost >= 0), \
           haven_tasks INTEGER NOT NULL DEFAULT 0 CHECK (haven_tasks >= 0), \
           agy_steps INTEGER NOT NULL DEFAULT 0 CHECK (agy_steps >= 0), \
           agy_fallback_used INTEGER NOT NULL DEFAULT 0 CHECK (agy_fallback_used IN (0, 1)), \
           updated_at TEXT NOT NULL\
         ); \
         CREATE TABLE IF NOT EXISTS agy_transcript_scan_state (\
           conversation_id TEXT PRIMARY KEY, \
           mtime_ms INTEGER NOT NULL, \
           file_size INTEGER NOT NULL, \
           daily_counts_json TEXT NOT NULL, \
           updated_at TEXT NOT NULL\
         ); \
         CREATE INDEX IF NOT EXISTS idx_agent_activity_daily_updated \
           ON agent_activity_daily(updated_at);",
    )
    .execute(conn)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub(crate) async fn refresh_and_load_heatmap(
    haven_db_path: &Path,
    opencode_override_path: Option<String>,
    agy_brain_override: Option<PathBuf>,
) -> Result<ActivityHeatmapResponse, String> {
    let opts = SqliteConnectOptions::new()
        .filename(haven_db_path)
        .create_if_missing(false)
        .busy_timeout(Duration::from_secs(5));
    let conn = SqlitePool::connect_with(opts)
        .await
        .map_err(|e| e.to_string())?;

    let result = run_refresh(
        &conn,
        opencode_override_path,
        agy_brain_override,
    )
    .await;

    let _ = conn.close().await;
    result
}

async fn run_refresh(
    conn: &SqlitePool,
    opencode_override_path: Option<String>,
    agy_brain_override: Option<PathBuf>,
) -> Result<ActivityHeatmapResponse, String> {
    ensure_schema(conn).await?;

    let local_offset_sec = sqlx::query(
        "SELECT CAST(strftime('%s', 'now', 'localtime') - strftime('%s', 'now') AS INTEGER)",
    )
    .fetch_one(conn)
    .await
    .map(|row| row_i64(&row, 0))
    .unwrap_or(0);

    let dates_row = sqlx::query(
        "SELECT date('now', 'localtime'), date('now', 'localtime', '-1 day'), date('now', 'localtime', '-370 days')",
    )
    .fetch_one(conn)
    .await
    .map_err(|e| e.to_string())?;
    let today_key: String = dates_row.try_get(0).map_err(|e| e.to_string())?;
    let yesterday_key: String = dates_row.try_get(1).map_err(|e| e.to_string())?;
    let cutoff_370_days: String = dates_row.try_get(2).map_err(|e| e.to_string())?;

    // Source 1: OpenCode.
    let mut opencode: HashMap<String, (i64, i64, f64)> = HashMap::new();
    let mut opencode_status = "missing".to_string();
    if let Some(path) = opencode_stats::resolve_opencode_db_path(opencode_override_path) {
        if path.is_file() {
            match opencode_stats::fetch_daily_stats(&path, HEATMAP_WINDOW_DAYS).await {
                Ok(stats) => {
                    opencode_status = match stats.status.as_str() {
                        "ok" => "ok",
                        "missing" => "missing",
                        "schema_unsupported" => "schema_unsupported",
                        _ => "error",
                    }
                    .to_string();
                    if stats.status == "ok" {
                        for point in stats.days {
                            opencode.insert(
                                point.date,
                                (point.message_count, point.total_tokens, point.cost_usd),
                            );
                        }
                    }
                }
                Err(_) => opencode_status = "error".to_string(),
            }
        }
    }

    // Source 2: Haven orchestration task runs across registered projects.
    let mut haven_tasks: HashMap<String, i64> = HashMap::new();
    let mut projects_scanned = 0usize;
    if let Ok(rows) = sqlx::query("SELECT path FROM agent_projects")
        .fetch_all(conn)
        .await
    {
        for row in rows {
            let Ok(project_path) = row.try_get::<String, _>(0) else {
                continue;
            };
            let task_runs_path = PathBuf::from(project_path).join(".tmp").join("task_runs.json");
            if let Some(counts) = read_task_runs_counts(&task_runs_path, local_offset_sec) {
                projects_scanned += 1;
                for (date, count) in counts {
                    *haven_tasks.entry(date).or_insert(0) += count;
                }
            }
        }
    }

    // Source 3: AGY transcripts with quota snapshot fallback.
    let agy_brain = agy_brain_override.or_else(default_brain_dir);
    let mut agy_days: HashMap<String, (i64, bool)> = HashMap::new();
    let mut agy_source = "none".to_string();
    if let Some(brain_dir) = agy_brain {
        if brain_dir.is_dir() {
            let counts = scan_transcripts(conn, &brain_dir, local_offset_sec).await?;
            for (date, steps) in counts {
                agy_days.insert(date, (steps, false));
            }
            agy_source = "transcripts".to_string();
        }
    }
    if agy_source == "none" {
        if let Some(drops) = quota_fallback_counts(conn, local_offset_sec).await {
            for (date, drop_pct) in drops {
                agy_days.insert(date, (drop_pct * 2, true));
            }
            if !agy_days.is_empty() {
                agy_source = "quota_fallback".to_string();
            }
        }
    }

    // Re-upsert H-0/H-1 and preserve historical maxima.
    let now_iso = format_iso_utc(now_epoch_sec());
    let mut all_dates: HashSet<String> = HashSet::new();
    all_dates.extend(opencode.keys().cloned());
    all_dates.extend(haven_tasks.keys().cloned());
    all_dates.extend(agy_days.keys().cloned());
    all_dates.insert(today_key.clone());
    all_dates.insert(yesterday_key.clone());

    let mut ordered_dates: Vec<String> = all_dates.into_iter().collect();
    ordered_dates.sort();

    let opencode_ok = opencode_status == "ok";
    for date in &ordered_dates {
        let is_fresh = *date == today_key || *date == yesterday_key;
        let (new_messages, new_tokens, new_cost) =
            opencode.get(date).copied().unwrap_or((0, 0, 0.0));
        let new_haven = haven_tasks.get(date).copied().unwrap_or(0);

        if is_fresh {
            let existing = fetch_existing(conn, date).await;
            let (messages, tokens, cost) = if opencode_ok {
                (new_messages, new_tokens, new_cost)
            } else {
                (existing.0, existing.1, existing.2)
            };
            let (agy_steps, agy_fallback) = if agy_source == "none" {
                (existing.4, existing.5 != 0)
            } else {
                agy_days
                    .get(date)
                    .copied()
                    .map(|(steps, fallback)| (steps, fallback))
                    .unwrap_or((0, false))
            };
            sqlx::query(
                "INSERT INTO agent_activity_daily \
                 (date, opencode_messages, opencode_tokens, opencode_cost, haven_tasks, agy_steps, agy_fallback_used, updated_at) \
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?) \
                 ON CONFLICT(date) DO UPDATE SET \
                   opencode_messages = excluded.opencode_messages, \
                   opencode_tokens = excluded.opencode_tokens, \
                   opencode_cost = excluded.opencode_cost, \
                   haven_tasks = excluded.haven_tasks, \
                   agy_steps = excluded.agy_steps, \
                   agy_fallback_used = excluded.agy_fallback_used, \
                   updated_at = excluded.updated_at",
            )
            .bind(date)
            .bind(messages)
            .bind(tokens)
            .bind(cost)
            .bind(new_haven)
            .bind(agy_steps)
            .bind(if agy_fallback { 1 } else { 0 })
            .bind(&now_iso)
            .execute(conn)
            .await
            .map_err(|e| e.to_string())?;
        } else {
            let (agy_steps, agy_fallback) = agy_days
                .get(date)
                .copied()
                .map(|(steps, fallback)| (steps, fallback))
                .unwrap_or((0, false));
            // AGY steps only follow the scan when transcripts are authoritative.
            let agy_update = if agy_source == "transcripts" {
                "agy_steps = excluded.agy_steps, agy_fallback_used = excluded.agy_fallback_used"
            } else {
                "agy_steps = agent_activity_daily.agy_steps, agy_fallback_used = agent_activity_daily.agy_fallback_used"
            };
            let sql = format!(
                "INSERT INTO agent_activity_daily \
                 (date, opencode_messages, opencode_tokens, opencode_cost, haven_tasks, agy_steps, agy_fallback_used, updated_at) \
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?) \
                 ON CONFLICT(date) DO UPDATE SET \
                   opencode_messages = MAX(agent_activity_daily.opencode_messages, excluded.opencode_messages), \
                   opencode_tokens = MAX(agent_activity_daily.opencode_tokens, excluded.opencode_tokens), \
                   opencode_cost = MAX(agent_activity_daily.opencode_cost, excluded.opencode_cost), \
                   haven_tasks = MAX(agent_activity_daily.haven_tasks, excluded.haven_tasks), \
                   {agy_update}, \
                   updated_at = excluded.updated_at"
            );
            sqlx::query(&sql)
                .bind(date)
                .bind(new_messages)
                .bind(new_tokens)
                .bind(new_cost)
                .bind(new_haven)
                .bind(agy_steps)
                .bind(if agy_fallback { 1 } else { 0 })
                .bind(&now_iso)
                .execute(conn)
                .await
                .map_err(|e| e.to_string())?;
        }
    }

    let rows = sqlx::query(
        "SELECT date, opencode_messages, opencode_tokens, opencode_cost, haven_tasks, agy_steps, agy_fallback_used \
         FROM agent_activity_daily WHERE date >= ? ORDER BY date ASC",
    )
    .bind(&cutoff_370_days)
    .fetch_all(conn)
    .await
    .map_err(|e| e.to_string())?;

    let mut days = Vec::with_capacity(rows.len());
    for row in &rows {
        days.push(ActivityHeatmapDay {
            date: row.try_get::<String, _>(0).unwrap_or_default(),
            opencode_messages: row_i64(row, 1),
            opencode_tokens: row_i64(row, 2),
            opencode_cost: row_f64(row, 3),
            haven_tasks: row_i64(row, 4),
            agy_steps: row_i64(row, 5),
            agy_fallback_used: row_i64(row, 6) != 0,
        });
    }

    Ok(ActivityHeatmapResponse {
        days,
        agy_source,
        opencode_status,
        projects_scanned,
        updated_at: now_iso,
    })
}

async fn fetch_existing(
    conn: &SqlitePool,
    date: &str,
) -> (i64, i64, f64, i64, i64, i64) {
    match sqlx::query(
        "SELECT opencode_messages, opencode_tokens, opencode_cost, haven_tasks, agy_steps, agy_fallback_used \
         FROM agent_activity_daily WHERE date = ?",
    )
    .bind(date)
    .fetch_optional(conn)
    .await
    {
        Ok(Some(row)) => (
            row_i64(&row, 0),
            row_i64(&row, 1),
            row_f64(&row, 2),
            row_i64(&row, 3),
            row_i64(&row, 4),
            row_i64(&row, 5),
        ),
        _ => (0, 0, 0.0, 0, 0, 0),
    }
}

fn read_task_runs_counts(path: &Path, local_offset_sec: i64) -> Option<HashMap<String, i64>> {
    if !path.is_file() {
        return None;
    }
    if std::fs::metadata(path).map(|m| m.len()).unwrap_or(0) > MAX_JSON_BYTES {
        return None;
    }
    let bytes = std::fs::read(path).ok()?;
    let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    let obj = value.as_object()?;
    let mut counts: HashMap<String, i64> = HashMap::new();
    for run in obj.values() {
        let timestamp = run
            .get("finished_at")
            .and_then(|v| v.as_str())
            .or_else(|| run.get("started_at").and_then(|v| v.as_str()));
        if let Some(date) = timestamp.and_then(|raw| iso_to_local_date(raw, local_offset_sec)) {
            *counts.entry(date).or_insert(0) += 1;
        }
    }
    Some(counts)
}

async fn scan_transcripts(
    conn: &SqlitePool,
    brain_dir: &Path,
    local_offset_sec: i64,
) -> Result<HashMap<String, i64>, String> {
    let mut states: HashMap<String, (i64, i64, String)> = HashMap::new();
    if let Ok(rows) = sqlx::query(
        "SELECT conversation_id, mtime_ms, file_size, daily_counts_json FROM agy_transcript_scan_state",
    )
    .fetch_all(conn)
    .await
    {
        for row in rows {
            let Ok(conversation_id) = row.try_get::<String, _>(0) else {
                continue;
            };
            let Ok(daily_counts_json) = row.try_get::<String, _>(3) else {
                continue;
            };
            states.insert(
                conversation_id,
                (row_i64(&row, 1), row_i64(&row, 2), daily_counts_json),
            );
        }
    }

    let mut totals: HashMap<String, i64> = HashMap::new();
    let mut seen: HashSet<String> = HashSet::new();
    let now_iso = format_iso_utc(now_epoch_sec());

    if let Ok(entries) = std::fs::read_dir(brain_dir) {
        for entry in entries.flatten() {
            if !entry.file_type().map(|t| t.is_dir()).unwrap_or(false) {
                continue;
            }
            let conversation_id = entry.file_name().to_string_lossy().into_owned();
            let transcript = entry
                .path()
                .join(".system_generated")
                .join("logs")
                .join("transcript.jsonl");
            let Ok(meta) = std::fs::metadata(&transcript) else {
                continue;
            };
            if !meta.is_file() {
                continue;
            }
            seen.insert(conversation_id.clone());
            let mtime_ms = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as i64)
                .unwrap_or(0);
            let file_size = meta.len() as i64;

            let cached = match states.get(&conversation_id) {
                Some((cached_mtime, cached_size, json)) if *cached_mtime == mtime_ms && *cached_size == file_size => {
                    serde_json::from_str::<HashMap<String, i64>>(json).ok()
                }
                _ => None,
            };

            let daily_counts = match cached {
                Some(counts) => counts,
                None => {
                    let counts = count_transcript_steps(&transcript, local_offset_sec);
                    let json = serde_json::to_string(&counts).map_err(|e| e.to_string())?;
                    sqlx::query(
                        "INSERT OR REPLACE INTO agy_transcript_scan_state \
                         (conversation_id, mtime_ms, file_size, daily_counts_json, updated_at) \
                         VALUES (?, ?, ?, ?, ?)",
                    )
                    .bind(&conversation_id)
                    .bind(mtime_ms)
                    .bind(file_size)
                    .bind(&json)
                    .bind(&now_iso)
                    .execute(conn)
                    .await
                    .map_err(|e| e.to_string())?;
                    counts
                }
            };

            for (date, count) in daily_counts {
                *totals.entry(date).or_insert(0) += count;
            }
        }
    }

    for conversation_id in states.keys() {
        if !seen.contains(conversation_id) {
            sqlx::query("DELETE FROM agy_transcript_scan_state WHERE conversation_id = ?")
                .bind(conversation_id)
                .execute(conn)
                .await
                .map_err(|e| e.to_string())?;
        }
    }

    Ok(totals)
}

fn count_transcript_steps(path: &Path, local_offset_sec: i64) -> HashMap<String, i64> {
    let mut counts: HashMap<String, i64> = HashMap::new();
    let Ok(file) = std::fs::File::open(path) else {
        return counts;
    };
    for line in BufReader::new(file).lines() {
        let Ok(line) = line else {
            continue;
        };
        let Ok(value) = serde_json::from_str::<serde_json::Value>(&line) else {
            continue;
        };
        let Some(created_at) = value.get("created_at").and_then(|v| v.as_str()) else {
            continue;
        };
        if let Some(date) = iso_to_local_date(created_at, local_offset_sec) {
            *counts.entry(date).or_insert(0) += 1;
        }
    }
    counts
}

async fn quota_fallback_counts(
    conn: &SqlitePool,
    local_offset_sec: i64,
) -> Option<HashMap<String, i64>> {
    let rows = sqlx::query(
        "SELECT model_group, window_label, remaining_pct, recorded_at FROM agy_quota_snapshots \
         ORDER BY model_group, window_label, recorded_at ASC",
    )
    .fetch_all(conn)
    .await
    .ok()?;

    let mut drops: HashMap<String, i64> = HashMap::new();
    let mut previous: HashMap<(String, String), i64> = HashMap::new();
    for row in &rows {
        let Ok(model_group) = row.try_get::<String, _>(0) else {
            continue;
        };
        let Ok(window_label) = row.try_get::<String, _>(1) else {
            continue;
        };
        let remaining = row_i64(row, 2);
        let Ok(recorded_at) = row.try_get::<String, _>(3) else {
            continue;
        };
        let key = (model_group, window_label);
        if let Some(prev) = previous.get(&key).copied() {
            let drop = prev - remaining;
            if drop > 0 {
                if let Some(date) = iso_to_local_date(&recorded_at, local_offset_sec) {
                    *drops.entry(date).or_insert(0) += drop;
                }
            }
        }
        previous.insert(key, remaining);
    }
    Some(drops)
}

#[tauri::command]
pub async fn get_agent_activity_heatmap(
    app: tauri::AppHandle,
    opencode_override_path: Option<String>,
) -> Result<ActivityHeatmapResponse, String> {
    let db_path = crate::paths::db_path(&app)?;
    refresh_owned(db_path, opencode_override_path).await
}

async fn refresh_owned(
    haven_db_path: PathBuf,
    opencode_override_path: Option<String>,
) -> Result<ActivityHeatmapResponse, String> {
    refresh_and_load_heatmap(&haven_db_path, opencode_override_path, None).await
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TestDir {
        path: PathBuf,
    }

    impl TestDir {
        fn new(name: &str) -> Self {
            let path = std::env::temp_dir().join(format!(
                "haven_heatmap_test_{}_{}_{}",
                std::process::id(),
                now_epoch_sec(),
                name
            ));
            std::fs::create_dir_all(&path).unwrap();
            Self { path }
        }
    }

    impl Drop for TestDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.path);
        }
    }

    fn seed_db(path: &Path) {
        tauri::async_runtime::block_on(async {
            let opts = SqliteConnectOptions::new()
                .filename(path)
                .create_if_missing(true);
            let conn = SqlitePool::connect_with(opts).await.unwrap();
            conn.close().await;
        });
    }

    fn db_exec(path: &Path, sql: &'static str) {
        tauri::async_runtime::block_on(async {
            let opts = SqliteConnectOptions::new()
                .filename(path)
                .create_if_missing(false);
            let conn = SqlitePool::connect_with(opts).await.unwrap();
            sqlx::raw_sql(sql).execute(&conn).await.unwrap();
            conn.close().await;
        });
    }

    fn epoch_for_day_offset(day_offset: i64) -> i64 {
        now_epoch_sec() - day_offset * 86_400
    }

    fn iso_utc_for_day_offset(day_offset: i64) -> String {
        format_iso_utc(epoch_for_day_offset(day_offset))
    }

    #[test]
    fn parses_iso_to_local_date() {
        assert_eq!(
            iso_to_local_date("2026-12-13T20:30:00Z", 8 * 3600).as_deref(),
            Some("2026-12-14")
        );
        assert_eq!(
            iso_to_local_date("2026-12-13T15:59:59Z", 8 * 3600).as_deref(),
            Some("2026-12-13")
        );
        assert_eq!(iso_to_local_date("bukan-tanggal", 8 * 3600), None);
    }

    #[test]
    fn incremental_transcript_scan_skips_unchanged_and_updates_modified() {
        let dir = TestDir::new("incremental");
        let db_path = dir.path.join("haven.db");
        seed_db(&db_path);
        let brain = dir.path.join("brain");
        let logs_dir = brain
            .join("conv-1")
            .join(".system_generated")
            .join("logs");
        std::fs::create_dir_all(&logs_dir).unwrap();
        let transcript = logs_dir.join("transcript.jsonl");
        let today = iso_utc_for_day_offset(0);
        let yesterday = iso_utc_for_day_offset(1);
        std::fs::write(
            &transcript,
            format!(
                "{{\"created_at\":\"{today}\",\"step\":1}}\n\
                 {{\"created_at\":\"{yesterday}\",\"step\":1}}\n\
                 {{\"corrupt\n",
            ),
        )
        .unwrap();

        let opencode_override = Some(dir.path.join("missing_opencode.db").to_string_lossy().into_owned());
        let first = tauri::async_runtime::block_on(refresh_and_load_heatmap(
            &db_path,
            opencode_override.clone(),
            Some(brain.clone()),
        ))
        .unwrap();
        assert_eq!(first.agy_source, "transcripts");
        assert_eq!(first.days.iter().map(|d| d.agy_steps).sum::<i64>(), 2);

        let second = tauri::async_runtime::block_on(refresh_and_load_heatmap(
            &db_path,
            opencode_override.clone(),
            Some(brain.clone()),
        ))
        .unwrap();
        assert_eq!(second.days.iter().map(|d| d.agy_steps).sum::<i64>(), 2);

        std::fs::write(
            &transcript,
            format!(
                "{{\"created_at\":\"{today}\",\"step\":1}}\n\
                 {{\"created_at\":\"{yesterday}\",\"step\":1}}\n\
                 {{\"created_at\":\"{today}\",\"step\":2}}\n",
            ),
        )
        .unwrap();
        let third = tauri::async_runtime::block_on(refresh_and_load_heatmap(
            &db_path,
            opencode_override,
            Some(brain),
        ))
        .unwrap();
        assert_eq!(third.days.iter().map(|d| d.agy_steps).sum::<i64>(), 3);
    }

    #[test]
    fn aggregates_haven_task_runs_and_preserves_history() {
        let dir = TestDir::new("haven_tasks");
        let db_path = dir.path.join("haven.db");
        seed_db(&db_path);
        let project = dir.path.join("project");
        let tmp = project.join(".tmp");
        std::fs::create_dir_all(&tmp).unwrap();
        let task_runs = tmp.join("task_runs.json");
        std::fs::write(
            &task_runs,
            format!(
                "{{\
                   \"a.md\":{{\"finished_at\":\"{}\"}},\
                   \"b.md\":{{\"finished_at\":\"{}\"}},\
                   \"c.md\":{{\"finished_at\":\"{}\"}}\
                 }}",
                iso_utc_for_day_offset(0),
                iso_utc_for_day_offset(1),
                iso_utc_for_day_offset(5),
            ),
        )
        .unwrap();

        let project_sql = format!(
            "CREATE TABLE IF NOT EXISTS agent_projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL); \
             INSERT INTO agent_projects (id, name, path) VALUES ('p1', 'p1', '{}');",
            project.to_string_lossy().replace('\'', "''")
        );
        tauri::async_runtime::block_on(async {
            let opts = SqliteConnectOptions::new()
                .filename(&db_path)
                .create_if_missing(false);
            let conn = SqlitePool::connect_with(opts).await.unwrap();
            sqlx::raw_sql(&project_sql).execute(&conn).await.unwrap();
            conn.close().await;
        });

        let opencode_override = Some(dir.path.join("missing_opencode.db").to_string_lossy().into_owned());
        let first = tauri::async_runtime::block_on(refresh_and_load_heatmap(
            &db_path,
            opencode_override.clone(),
            Some(dir.path.join("no_brain")),
        ))
        .unwrap();
        assert_eq!(first.projects_scanned, 1);
        assert_eq!(
            first.days.iter().filter(|d| d.haven_tasks > 0).count(),
            3
        );

        std::fs::remove_file(&task_runs).unwrap();
        let second = tauri::async_runtime::block_on(refresh_and_load_heatmap(
            &db_path,
            opencode_override,
            Some(dir.path.join("no_brain")),
        ))
        .unwrap();
        assert_eq!(second.projects_scanned, 0);
        assert_eq!(
            second.days.iter().filter(|d| d.haven_tasks > 0).count(),
            1
        );
        assert_eq!(second.days.iter().map(|d| d.haven_tasks).sum::<i64>(), 1);
    }

    #[test]
    fn falls_back_to_agy_quota_snapshots_when_brain_missing() {
        let dir = TestDir::new("quota_fallback");
        let db_path = dir.path.join("haven.db");
        seed_db(&db_path);
        db_exec(
            &db_path,
            "CREATE TABLE IF NOT EXISTS agy_quota_snapshots (\
               id INTEGER PRIMARY KEY AUTOINCREMENT, \
               model_group TEXT NOT NULL, \
               window_label TEXT NOT NULL, \
               remaining_pct INTEGER NOT NULL CHECK (remaining_pct BETWEEN 0 AND 100), \
               reset_at TEXT, \
               recorded_at TEXT NOT NULL\
             );",
        );
        let base = epoch_for_day_offset(0) - 4 * 3600;
        let inserts = [(0i64, 100i64), (1, 80), (2, 100), (3, 90)]
            .iter()
            .map(|(hour_offset, remaining)| {
                format!(
                    "INSERT INTO agy_quota_snapshots (model_group, window_label, remaining_pct, recorded_at) \
                     VALUES ('gemini', '5h', {remaining}, '{}');",
                    format_iso_utc(base + hour_offset * 3600)
                )
            })
            .collect::<Vec<_>>()
            .join(" ");
        tauri::async_runtime::block_on(async {
            let opts = SqliteConnectOptions::new()
                .filename(&db_path)
                .create_if_missing(false);
            let conn = SqlitePool::connect_with(opts).await.unwrap();
            sqlx::raw_sql(&inserts).execute(&conn).await.unwrap();
            conn.close().await;
        });

        let opencode_override = Some(dir.path.join("missing_opencode.db").to_string_lossy().into_owned());
        let response = tauri::async_runtime::block_on(refresh_and_load_heatmap(
            &db_path,
            opencode_override,
            Some(dir.path.join("no_brain")),
        ))
        .unwrap();
        assert_eq!(response.agy_source, "quota_fallback");
        let fallback_day = response
            .days
            .iter()
            .find(|d| d.agy_steps == 60)
            .expect("hari dengan 60 step");
        assert!(fallback_day.agy_fallback_used);
    }
}



