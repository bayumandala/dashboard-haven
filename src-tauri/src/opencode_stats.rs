use serde::Serialize;
use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection, SqliteRow};
use sqlx::{Connection, Row};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenCodeDailyPoint {
    pub date: String,
    pub total_tokens: i64,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub reasoning_tokens: i64,
    pub cache_read_tokens: i64,
    pub cache_write_tokens: i64,
    pub cost_usd: f64,
    pub message_count: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenCodeDailyStatsResponse {
    pub status: String,
    pub db_path: Option<String>,
    pub schema_source: Option<String>,
    pub days: Vec<OpenCodeDailyPoint>,
    pub error: Option<String>,
}

type FileStamp = (Option<SystemTime>, u64, Option<SystemTime>, u64);

#[derive(Clone)]
struct CachedEntry {
    stamp: FileStamp,
    response: OpenCodeDailyStatsResponse,
}

#[derive(Default)]
pub struct OpenCodeStatsCache(Mutex<HashMap<(PathBuf, u32, String), CachedEntry>>);

const MAX_CACHE_ENTRIES: usize = 16;

#[cfg(windows)]
fn local_today_key() -> String {
    #[repr(C)]
    struct SystemTime {
        year: u16,
        month: u16,
        _day_of_week: u16,
        day: u16,
        _hour: u16,
        _minute: u16,
        _second: u16,
        _milliseconds: u16,
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetLocalTime(system_time: *mut SystemTime);
    }
    let mut st = SystemTime {
        year: 0,
        month: 0,
        _day_of_week: 0,
        day: 0,
        _hour: 0,
        _minute: 0,
        _second: 0,
        _milliseconds: 0,
    };
    unsafe { GetLocalTime(&mut st) };
    format!("{}-{:02}-{:02}", st.year, st.month, st.day)
}

#[cfg(not(windows))]
fn local_today_key() -> String {
    // Fallback UTC: non-Windows tidak punya GetLocalTime di modul ini.
    let secs = SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let z = secs.div_euclid(86_400) + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let mut y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    if m <= 2 {
        y += 1;
    }
    format!("{y}-{m:02}-{d:02}")
}

fn env_path_buf(var: &str) -> Option<PathBuf> {
    std::env::var_os(var)
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
}

pub(crate) fn resolve_opencode_db_path(override_path: Option<String>) -> Option<PathBuf> {
    if let Some(raw) = override_path {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            return Some(PathBuf::from(trimmed));
        }
    }

    let userprofile_primary = env_path_buf("USERPROFILE")
        .map(|base| base.join(".local").join("share").join("opencode").join("opencode.db"));
    let home_primary = env_path_buf("HOME").map(|base| {
        base.join(".local").join("share").join("opencode").join("opencode.db")
    });
    let localappdata = env_path_buf("LOCALAPPDATA").map(|base| base.join("opencode").join("opencode.db"));
    let appdata = env_path_buf("APPDATA").map(|base| base.join("opencode").join("opencode.db"));

    for candidate in [
        userprofile_primary.clone(),
        home_primary,
        localappdata,
        appdata,
    ]
    .into_iter()
    .flatten()
    {
        if candidate.is_file() {
            return Some(candidate);
        }
    }

    userprofile_primary
}

fn file_metadata_stamp(path: &Path) -> (Option<SystemTime>, u64) {
    match std::fs::metadata(path) {
        Ok(meta) => (meta.modified().ok(), meta.len()),
        Err(_) => (None, 0),
    }
}

fn file_stamp(path: &Path) -> FileStamp {
    let (db_mtime, db_len) = file_metadata_stamp(path);
    let wal_path = PathBuf::from(format!("{}-wal", path.to_string_lossy()));
    let (wal_mtime, wal_len) = file_metadata_stamp(&wal_path);
    (db_mtime, db_len, wal_mtime, wal_len)
}

fn empty_response(status: &str, db_path: Option<String>) -> OpenCodeDailyStatsResponse {
    OpenCodeDailyStatsResponse {
        status: status.to_string(),
        db_path,
        schema_source: None,
        days: vec![],
        error: None,
    }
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

fn rows_to_points(rows: Vec<SqliteRow>) -> Vec<OpenCodeDailyPoint> {
    let mut points = Vec::new();
    for row in &rows {
        let Some(date) = row.try_get::<Option<String>, _>(0).ok().flatten() else {
            continue;
        };
        if date.is_empty() {
            continue;
        }
        let input_tokens = row_i64(row, 1);
        let output_tokens = row_i64(row, 2);
        let reasoning_tokens = row_i64(row, 3);
        let cache_read_tokens = row_i64(row, 4);
        let cache_write_tokens = row_i64(row, 5);
        points.push(OpenCodeDailyPoint {
            date,
            total_tokens: input_tokens
                + output_tokens
                + reasoning_tokens
                + cache_read_tokens
                + cache_write_tokens,
            input_tokens,
            output_tokens,
            reasoning_tokens,
            cache_read_tokens,
            cache_write_tokens,
            cost_usd: row_f64(row, 6),
            message_count: row_i64(row, 7),
        });
    }
    points
}

pub(crate) async fn fetch_daily_stats(
    path: &Path,
    days: u32,
) -> Result<OpenCodeDailyStatsResponse, String> {
    let opts = SqliteConnectOptions::new()
        .filename(path)
        .read_only(true)
        .create_if_missing(false)
        .busy_timeout(Duration::from_secs(3));
    let mut conn = SqliteConnection::connect_with(&opts)
        .await
        .map_err(|e| e.to_string())?;

    let result = async {
        let db_path = Some(path.to_string_lossy().into_owned());
        let cutoff = format!("-{} days", days.saturating_sub(1));

        let table_rows = sqlx::query("SELECT name FROM sqlite_master WHERE type = 'table'")
            .fetch_all(&mut conn)
            .await
            .map_err(|e| e.to_string())?;
        let tables: HashSet<String> = table_rows
            .iter()
            .filter_map(|row| row.try_get::<String, _>(0).ok())
            .collect();

        let (sql, schema_source) = if tables.contains("session_message") {
            (
                "SELECT \
                    date(time_created / 1000, 'unixepoch', 'localtime') AS date, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.input') AS INTEGER), 0)), 0) AS input_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.output') AS INTEGER), 0)), 0) AS output_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.reasoning') AS INTEGER), 0)), 0) AS reasoning_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.cache.read') AS INTEGER), 0)), 0) AS cache_read_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.cache.write') AS INTEGER), 0)), 0) AS cache_write_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.cost') AS REAL), 0.0)), 0.0) AS cost_usd, \
                    COUNT(*) AS message_count \
                 FROM session_message \
                 WHERE type = 'assistant' \
                   AND date(time_created / 1000, 'unixepoch', 'localtime') >= date('now', 'localtime', ?) \
                 GROUP BY date(time_created / 1000, 'unixepoch', 'localtime') \
                 ORDER BY date(time_created / 1000, 'unixepoch', 'localtime') ASC",
                "session_message",
            )
        } else if tables.contains("session_v2") {
            (
                "SELECT \
                    date(time_created / 1000, 'unixepoch', 'localtime') AS date, \
                    COALESCE(SUM(tokens_input), 0) AS input_tokens, \
                    COALESCE(SUM(tokens_output), 0) AS output_tokens, \
                    COALESCE(SUM(tokens_reasoning), 0) AS reasoning_tokens, \
                    COALESCE(SUM(tokens_cache_read), 0) AS cache_read_tokens, \
                    COALESCE(SUM(tokens_cache_write), 0) AS cache_write_tokens, \
                    COALESCE(SUM(cost), 0.0) AS cost_usd, \
                    COUNT(*) AS message_count \
                 FROM session_v2 \
                 WHERE date(time_created / 1000, 'unixepoch', 'localtime') >= date('now', 'localtime', ?) \
                 GROUP BY date(time_created / 1000, 'unixepoch', 'localtime') \
                 ORDER BY date(time_created / 1000, 'unixepoch', 'localtime') ASC",
                "session_v2",
            )
        } else if tables.contains("message") {
            (
                "SELECT \
                    date(time_created / 1000, 'unixepoch', 'localtime') AS date, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.input') AS INTEGER), 0)), 0) AS input_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.output') AS INTEGER), 0)), 0) AS output_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.reasoning') AS INTEGER), 0)), 0) AS reasoning_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.cache.read') AS INTEGER), 0)), 0) AS cache_read_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.tokens.cache.write') AS INTEGER), 0)), 0) AS cache_write_tokens, \
                    COALESCE(SUM(COALESCE(CAST(json_extract(data, '$.cost') AS REAL), 0.0)), 0.0) AS cost_usd, \
                    COUNT(*) AS message_count \
                 FROM message \
                 WHERE json_extract(data, '$.role') = 'assistant' \
                   AND date(time_created / 1000, 'unixepoch', 'localtime') >= date('now', 'localtime', ?) \
                 GROUP BY date(time_created / 1000, 'unixepoch', 'localtime') \
                 ORDER BY date(time_created / 1000, 'unixepoch', 'localtime') ASC",
                "message",
            )
        } else {
            return Ok(empty_response("schema_unsupported", db_path));
        };

        let rows = sqlx::query(sql)
            .bind(&cutoff)
            .fetch_all(&mut conn)
            .await
            .map_err(|e| e.to_string())?;

        Ok(OpenCodeDailyStatsResponse {
            status: "ok".to_string(),
            db_path,
            schema_source: Some(schema_source.to_string()),
            days: rows_to_points(rows),
            error: None,
        })
    }
    .await;

    let _ = conn.close().await;
    result
}

#[tauri::command]
pub async fn get_opencode_daily_stats(
    days: u32,
    override_path: Option<String>,
    cache: tauri::State<'_, OpenCodeStatsCache>,
) -> Result<OpenCodeDailyStatsResponse, String> {
    let clamped_days = days.clamp(1, 90);

    let Some(path) = resolve_opencode_db_path(override_path) else {
        return Ok(empty_response("missing", None));
    };
    let db_path = Some(path.to_string_lossy().into_owned());

    if !path.is_file() {
        return Ok(empty_response("missing", db_path));
    }

    let stamp = file_stamp(&path);
    let cache_key = (path.clone(), clamped_days, local_today_key());
    {
        let entries = cache
            .0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(entry) = entries.get(&cache_key) {
            if entry.stamp == stamp {
                return Ok(entry.response.clone());
            }
        }
    }

    match fetch_daily_stats(&path, clamped_days).await {
        Ok(response) => {
            if response.status == "ok" {
                let mut entries = cache
                    .0
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                // shortcut: clear-all saat penuh, upgrade ke LRU bila cache sering miss.
                if !entries.contains_key(&cache_key) && entries.len() >= MAX_CACHE_ENTRIES {
                    entries.clear();
                }
                entries.insert(
                    cache_key,
                    CachedEntry {
                        stamp,
                        response: response.clone(),
                    },
                );
            }
            Ok(response)
        }
        Err(msg) => Ok(OpenCodeDailyStatsResponse {
            status: "error".to_string(),
            db_path,
            schema_source: None,
            days: vec![],
            error: Some(msg),
        }),
    }
}
