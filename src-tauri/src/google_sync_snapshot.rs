use std::{collections::BTreeMap, path::Path};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use sqlx::{Connection, SqliteConnection, sqlite::SqliteConnectOptions};

const VERSION: u32 = 1;
const BASE_KEY: &str = "google_sync.base";
const NOTES: &str = "key IN ('quick_notes', 'quick_notes_list')";

// Order follows foreign-key dependencies. Device settings, paths and integration caches stay local.
const TABLES: &[(&str, &[&str])] = &[
    (
        "projects",
        &[
            "id",
            "name",
            "category",
            "lifecycle_status",
            "health_status",
            "blocker_note",
            "deadline",
            "sort_order",
            "created_at",
            "updated_at",
            "deleted_at",
        ],
    ),
    (
        "tasks",
        &[
            "id",
            "project_id",
            "title",
            "priority",
            "importance",
            "due_date",
            "est_minutes",
            "actual_minutes",
            "is_done",
            "completed_at",
            "sort_order",
            "created_at",
            "updated_at",
            "deleted_at",
            "note",
        ],
    ),
    (
        "focus_sessions",
        &[
            "id",
            "task_id",
            "planned_minutes",
            "actual_minutes",
            "started_at",
            "ended_at",
            "completed",
            "created_at",
            "updated_at",
            "deleted_at",
        ],
    ),
    (
        "habits",
        &[
            "id",
            "name",
            "target_per_week",
            "routine_time",
            "target_metric",
            "unit",
            "sort_order",
            "is_active",
            "created_at",
            "updated_at",
            "deleted_at",
        ],
    ),
    (
        "habit_logs",
        &[
            "id",
            "habit_id",
            "log_date",
            "completed",
            "metric_value",
            "created_at",
            "updated_at",
            "deleted_at",
        ],
    ),
    (
        "skill_logs",
        &[
            "id",
            "topic",
            "source_material",
            "duration_minutes",
            "key_takeaway",
            "log_date",
            "created_at",
            "updated_at",
            "deleted_at",
        ],
    ),
    (
        "daily_reviews",
        &[
            "id",
            "review_date",
            "energy_score",
            "focus_score",
            "daily_win",
            "adjustment_note",
            "closed_at",
            "created_at",
            "updated_at",
            "deleted_at",
        ],
    ),
    ("app_settings", &["key", "value", "updated_at"]),
];

type Record = BTreeMap<String, Value>;

#[derive(Deserialize, Serialize)]
pub(super) struct Snapshot {
    format: String,
    version: u32,
    tables: BTreeMap<String, Vec<Record>>,
}

impl Snapshot {
    pub fn digest(&self) -> Result<String, String> {
        let bytes = serde_json::to_vec(self).map_err(|e| e.to_string())?;
        Ok(format!("{:x}", Sha256::digest(bytes)))
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, String> {
        let mut snapshot: Self = serde_json::from_slice(bytes)
            .map_err(|_| "Snapshot Google Drive tidak valid.".to_string())?;
        if snapshot.format != "haven-drive-snapshot" || snapshot.version != VERSION {
            return Err("Versi snapshot memerlukan versi Haven yang kompatibel.".into());
        }
        if snapshot.tables.len() != TABLES.len() {
            return Err("Daftar tabel snapshot Google Drive tidak valid.".into());
        }
        for &(table, columns) in TABLES {
            let rows = snapshot
                .tables
                .get_mut(table)
                .ok_or_else(|| "Tabel snapshot Google Drive tidak lengkap.".to_string())?;
            let key = columns[0];
            for row in rows.iter() {
                let valid_key = row.get(key).and_then(Value::as_str).is_some_and(|value| {
                    !value.is_empty()
                        && (table != "app_settings"
                            || matches!(value, "quick_notes" | "quick_notes_list"))
                });
                if !valid_key
                    || row.len() != columns.len()
                    || !columns.iter().all(|column| {
                        row.get(*column).is_some_and(|value| {
                            value.is_null() || value.is_string() || value.is_number()
                        })
                    })
                {
                    return Err("Baris snapshot Google Drive tidak valid.".into());
                }
            }
            rows.sort_by(|a, b| a[key].as_str().cmp(&b[key].as_str()));
            if rows.windows(2).any(|pair| pair[0][key] == pair[1][key]) {
                return Err("ID ganda dalam snapshot Google Drive.".into());
            }
        }
        Ok(snapshot)
    }
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Baseline {
    pub id: String,
    pub digest: String,
    pub synced_at: String,
}

pub(super) fn db_error(error: sqlx::Error) -> String {
    format!("Gagal membuka atau memperbarui data sinkronisasi Haven ({error}).")
}

pub(super) async fn connect(path: &Path) -> Result<SqliteConnection, String> {
    let options = SqliteConnectOptions::new()
        .filename(path)
        .foreign_keys(true);
    SqliteConnection::connect_with(&options)
        .await
        .map_err(db_error)
}

pub(super) async fn read(conn: &mut SqliteConnection) -> Result<Snapshot, String> {
    let mut tables = BTreeMap::new();
    for &(table, columns) in TABLES {
        let fields = columns
            .iter()
            .map(|column| format!("'{column}', {column}"))
            .collect::<Vec<_>>()
            .join(", ");
        let filter = if table == "app_settings" { NOTES } else { "1" };
        let sql = format!(
            "SELECT json_object({fields}) FROM {table} WHERE {filter} ORDER BY {} COLLATE BINARY",
            columns[0],
        );
        let rows: Vec<String> = sqlx::query_scalar(&sql)
            .fetch_all(&mut *conn)
            .await
            .map_err(db_error)?;
        let records = rows
            .iter()
            .map(|row| serde_json::from_str(row))
            .collect::<Result<_, _>>()
            .map_err(|e| e.to_string())?;
        tables.insert(table.to_string(), records);
    }
    Ok(Snapshot {
        format: "haven-drive-snapshot".into(),
        version: VERSION,
        tables,
    })
}

pub(super) async fn baseline(conn: &mut SqliteConnection) -> Result<Option<Baseline>, String> {
    let value: Option<String> = sqlx::query_scalar("SELECT value FROM app_settings WHERE key = ?")
        .bind(BASE_KEY)
        .fetch_optional(conn)
        .await
        .map_err(db_error)?;
    value
        .map(|value| serde_json::from_str(&value).map_err(|e| e.to_string()))
        .transpose()
}

pub(super) async fn save_baseline(
    conn: &mut SqliteConnection,
    baseline: &Baseline,
) -> Result<(), String> {
    sqlx::query("INSERT INTO app_settings(key, value, updated_at) VALUES (?, ?, ?) \
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
        .bind(BASE_KEY)
        .bind(serde_json::to_string(baseline).map_err(|e| e.to_string())?)
        .bind(&baseline.synced_at)
        .execute(conn).await.map_err(db_error)?;
    Ok(())
}

pub(super) async fn prepare_profile_copy(conn: &mut SqliteConnection) -> Result<(), String> {
    sqlx::query("DELETE FROM app_settings WHERE key = ? OR key = 'timer.state'")
        .bind(BASE_KEY)
        .execute(conn)
        .await
        .map_err(db_error)?;
    Ok(())
}

pub(super) async fn apply(conn: &mut SqliteConnection, snapshot: &Snapshot) -> Result<(), String> {
    let timer: Option<String> = sqlx::query_scalar(
        "SELECT json_extract(value, '$.status') FROM app_settings WHERE key = 'timer.state'",
    )
    .fetch_optional(&mut *conn)
    .await
    .map_err(db_error)?
    .flatten();
    if timer.is_some_and(|status| status != "idle") {
        return Err("Selesaikan timer fokus sebelum mengambil data dari Drive.".into());
    }

    sqlx::query("PRAGMA defer_foreign_keys = ON")
        .execute(&mut *conn)
        .await
        .map_err(db_error)?;
    for &(table, columns) in TABLES.iter().rev() {
        let rows = serde_json::to_string(&snapshot.tables[table]).map_err(|e| e.to_string())?;
        let key = columns[0];
        let filter = if table == "app_settings" { NOTES } else { "1" };
        let sql = format!(
            "DELETE FROM {table} WHERE ({filter}) AND {key} NOT IN \
             (SELECT json_extract(value, '$.{key}') FROM json_each(?))",
        );
        sqlx::query(&sql)
            .bind(rows)
            .execute(&mut *conn)
            .await
            .map_err(db_error)?;
    }
    for &(table, columns) in TABLES {
        let key = columns[0];
        let values = columns
            .iter()
            .map(|column| format!("json_extract(value, '$.{column}')"))
            .collect::<Vec<_>>()
            .join(", ");
        let updates = columns[1..]
            .iter()
            .map(|column| format!("{column} = excluded.{column}"))
            .collect::<Vec<_>>()
            .join(", ");
        let sql = format!(
            "INSERT INTO {table}({}) SELECT {values} FROM json_each(?) WHERE true \
             ON CONFLICT({key}) DO UPDATE SET {updates}",
            columns.join(", "),
        );
        let rows = serde_json::to_string(&snapshot.tables[table]).map_err(|e| e.to_string())?;
        sqlx::query(&sql)
            .bind(rows)
            .execute(&mut *conn)
            .await
            .map_err(db_error)?;
    }
    Ok(())
}
