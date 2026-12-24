use serde::Serialize;
use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection};
use sqlx::{Connection, Row};
use std::path::{Path, PathBuf};
use tauri::AppHandle;

use crate::paths;

pub const BACKUP_PREFIX: &str = "haven_backup_";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupResult {
    pub path: String,
    pub size_bytes: u64,
    pub removed: Vec<String>,
}

pub fn is_valid_date_stamp(s: &str) -> bool {
    let bytes = s.as_bytes();
    if bytes.len() != 10 {
        return false;
    }
    bytes.iter().enumerate().all(|(i, b)| match i {
        4 | 7 => *b == b'-',
        _ => b.is_ascii_digit(),
    })
}

fn is_backup_filename(name: &str) -> bool {
    match name.strip_prefix(BACKUP_PREFIX).and_then(|rest| rest.strip_suffix(".db")) {
        Some(date) => is_valid_date_stamp(date),
        None => false,
    }
}

pub fn select_files_to_delete(names: &[String], keep: usize) -> Vec<String> {
    let mut matching: Vec<String> = names
        .iter()
        .filter(|name| is_backup_filename(name))
        .cloned()
        .collect();
    matching.sort_by(|a, b| b.cmp(a));
    if matching.len() <= keep {
        return Vec::new();
    }
    matching[keep..].to_vec()
}

fn is_pre_migration_dir(dest: &Path, data_dir: &Path) -> bool {
    dest == data_dir.join("pre-migration")
        || (dest.file_name().map(|n| n == "pre-migration").unwrap_or(false)
            && dest.parent() == Some(data_dir))
}

fn is_same_file(a: &Path, b: &Path) -> bool {
    match (std::fs::canonicalize(a), std::fs::canonicalize(b)) {
        (Ok(a_c), Ok(b_c)) => a_c == b_c,
        _ => false,
    }
}

fn replace_file_safe(tmp_path: &Path, final_path: &Path) -> Result<(), String> {
    let prev_path = sidecar_path(final_path, ".prev.tmp");
    if prev_path.exists() {
        if let Err(e) = std::fs::remove_file(&prev_path) {
            let _ = std::fs::remove_file(tmp_path);
            return Err(format!("IO:{e}"));
        }
    }
    let mut moved_existing = false;
    if final_path.exists() {
        if let Err(e) = std::fs::rename(final_path, &prev_path) {
            let _ = std::fs::remove_file(tmp_path);
            return Err(format!("IO:{e}"));
        }
        moved_existing = true;
    }
    match std::fs::rename(tmp_path, final_path) {
        Ok(()) => {
            if moved_existing {
                let _ = std::fs::remove_file(&prev_path);
            }
            Ok(())
        }
        Err(e) => {
            if moved_existing {
                let _ = std::fs::rename(&prev_path, final_path);
            }
            let _ = std::fs::remove_file(tmp_path);
            Err(format!("IO:{e}"))
        }
    }
}

#[tauri::command]
pub async fn backup_database(
    app: AppHandle,
    dest_dir: String,
    date_stamp: String,
    keep: u32,
) -> Result<BackupResult, String> {
    if !is_valid_date_stamp(&date_stamp) {
        return Err("INVALID_DATE".to_string());
    }

    let data_dir = paths::data_dir(&app)?;
    let dest = PathBuf::from(&dest_dir);
    if is_pre_migration_dir(&dest, &data_dir) {
        std::fs::create_dir_all(&dest).map_err(|e| format!("IO:{e}"))?;
    } else if !dest.is_dir() {
        return Err("BACKUP_DIR_NOT_FOUND".to_string());
    }

    let tmp_name = format!("{BACKUP_PREFIX}{date_stamp}.tmp.db");
    let final_name = format!("{BACKUP_PREFIX}{date_stamp}.db");
    let tmp_path = dest.join(&tmp_name);
    let final_path = dest.join(&final_name);

    if tmp_path.exists() {
        std::fs::remove_file(&tmp_path).map_err(|e| format!("IO:{e}"))?;
    }

    let db_path = paths::db_path(&app)?;

    if let Err(err) = vacuum_into_file(&db_path, &tmp_path).await {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(err);
    }

    if let Err(err) = check_integrity(&tmp_path).await {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(err);
    }

    replace_file_safe(&tmp_path, &final_path)?;

    let size_bytes = std::fs::metadata(&final_path)
        .map_err(|e| format!("IO:{e}"))?
        .len();

    let mut removed: Vec<String> = Vec::new();
    match std::fs::read_dir(&dest) {
        Ok(entries) => {
            let names: Vec<String> = entries
                .flatten()
                .filter_map(|entry| entry.file_name().into_string().ok())
                .collect();
            for name in select_files_to_delete(&names, keep as usize) {
                match std::fs::remove_file(dest.join(&name)) {
                    Ok(()) => removed.push(name),
                    Err(e) => eprintln!("backup rotation: gagal hapus {name}: {e}"),
                }
            }
        }
        Err(e) => eprintln!("backup rotation: gagal baca folder {}: {e}", dest.display()),
    }

    Ok(BackupResult {
        path: final_path.to_string_lossy().into_owned(),
        size_bytes,
        removed,
    })
}

fn has_db_extension(path: &Path) -> bool {
    path.extension()
        .map(|ext| ext.eq_ignore_ascii_case("db"))
        .unwrap_or(false)
}

fn validate_restore_source(path: &Path) -> Result<(), String> {
    if !has_db_extension(path) {
        return Err("RESTORE_INVALID_EXTENSION".to_string());
    }
    if !path.is_file() {
        return Err("RESTORE_FILE_NOT_FOUND".to_string());
    }
    Ok(())
}

fn unix_millis_now() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn pre_restore_backup_name() -> String {
    format!("haven_pre_restore_{}.db", unix_millis_now())
}

fn sidecar_path(db_path: &Path, suffix: &str) -> PathBuf {
    let mut name = db_path.as_os_str().to_os_string();
    name.push(suffix);
    PathBuf::from(name)
}

async fn check_integrity(path: &Path) -> Result<(), String> {
    let options = SqliteConnectOptions::new()
        .filename(path)
        .read_only(true)
        .create_if_missing(false);
    let pool = sqlx::SqlitePool::connect_with(options)
        .await
        .map_err(|e| format!("INTEGRITY_FAILED:{e}"))?;
    let result = async {
        let rows = sqlx::query("PRAGMA integrity_check;")
            .fetch_all(&pool)
            .await
            .map_err(|e| format!("INTEGRITY_FAILED:{e}"))?;
        let values: Vec<String> = rows
            .iter()
            .map(|row| row.try_get::<String, _>(0))
            .collect::<Result<_, _>>()
            .map_err(|e| format!("INTEGRITY_FAILED:{e}"))?;
        if values.len() == 1 && values[0] == "ok" {
            Ok::<(), String>(())
        } else {
            Err(format!("INTEGRITY_FAILED:{}", values.join("; ")))
        }
    }
    .await;
    pool.close().await;
    result
}

pub(crate) async fn vacuum_into_file(source: &Path, dest: &Path) -> Result<(), String> {
    let options = SqliteConnectOptions::new()
        .filename(source)
        .create_if_missing(false);
    let mut conn = SqliteConnection::connect_with(&options)
        .await
        .map_err(|e| format!("VACUUM_FAILED:{e}"))?;
    let dest_str = dest.to_string_lossy().into_owned();
    let result = sqlx::query("VACUUM INTO ?1")
        .bind(&dest_str)
        .execute(&mut conn)
        .await
        .map(|_| ())
        .map_err(|e| format!("VACUUM_FAILED:{e}"));
    conn.close().await.ok();
    result
}

#[tauri::command]
pub async fn restore_database(app: AppHandle, source_path: String) -> Result<String, String> {
    let source = PathBuf::from(&source_path);
    validate_restore_source(&source)?;
    check_integrity(&source).await?;

    let db_path = paths::db_path(&app)?;
    let data_dir = paths::data_dir(&app)?;

    if db_path.exists() && is_same_file(&source, &db_path) {
        return Err("RESTORE_SAME_DB".to_string());
    }

    let mut safety_path: Option<PathBuf> = None;
    if db_path.exists() {
        let safety = data_dir.join(pre_restore_backup_name());
        if let Err(err) = vacuum_into_file(&db_path, &safety).await {
            let _ = std::fs::remove_file(&safety);
            return Err(err);
        }
        safety_path = Some(safety);
    }

    let tmp_path = data_dir.join(format!("haven_restore_{}.tmp.db", unix_millis_now()));
    if let Err(e) = std::fs::copy(&source, &tmp_path) {
        return Err(format!("IO:{e}"));
    }

    for suffix in ["-wal", "-shm"] {
        let sidecar = sidecar_path(&db_path, suffix);
        if sidecar.exists() {
            if let Err(e) = std::fs::remove_file(&sidecar) {
                let _ = std::fs::remove_file(&tmp_path);
                return Err(format!("IO:{e}"));
            }
        }
    }

    if db_path.exists() {
        if let Err(e) = std::fs::remove_file(&db_path) {
            let _ = std::fs::remove_file(&tmp_path);
            return Err(format!("IO:{e}"));
        }
    }
    if let Err(e) = std::fs::rename(&tmp_path, &db_path) {
        let _ = std::fs::remove_file(&tmp_path);
        let mut msg = format!("IO:{e}");
        if let Some(ref safety) = safety_path {
            if let Err(rb_e) = std::fs::copy(safety, &db_path) {
                msg = format!("IO:{e}; rollback gagal: {rb_e}");
            }
        }
        return Err(msg);
    }

    Ok(db_path.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valid_date_stamp() {
        assert!(is_valid_date_stamp("2026-12-09"));
        assert!(!is_valid_date_stamp("2026-12-9"));
        assert!(!is_valid_date_stamp("../../x"));
        assert!(!is_valid_date_stamp(""));
        assert!(!is_valid_date_stamp("2026/12/09"));
        assert!(!is_valid_date_stamp("2026-12-091"));
        assert!(!is_valid_date_stamp("abcd-ef-gh"));
    }

    fn nine_backups() -> Vec<String> {
        (1..=9)
            .map(|day| format!("haven_backup_2026-12-{day:02}.db"))
            .collect()
    }

    #[test]
    fn select_deletes_two_oldest_and_skips_foreign() {
        let mut names = nine_backups();
        names.push("catatan.txt".to_string());
        names.push("haven_backup_2026-12-01.tmp.db".to_string());
        let deleted = select_files_to_delete(&names, 7);
        assert_eq!(
            deleted,
            vec![
                "haven_backup_2026-12-02.db".to_string(),
                "haven_backup_2026-12-01.db".to_string(),
            ]
        );
    }

    #[test]
    fn select_keeps_all_when_not_exceeding_keep() {
        let names = nine_backups();
        assert!(select_files_to_delete(&names, 9).is_empty());
        assert!(select_files_to_delete(&names, 20).is_empty());
    }

    #[test]
    fn select_keep_zero_deletes_all_matching() {
        let mut names = nine_backups();
        names.push("catatan.txt".to_string());
        let deleted = select_files_to_delete(&names, 0);
        assert_eq!(deleted.len(), 9);
        assert!(!deleted.iter().any(|n| n == "catatan.txt"));
    }

    fn temp_restore_path(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!(
            "haven_restore_test_{}_{}_{}",
            std::process::id(),
            unix_millis_now(),
            name
        ))
    }

    #[test]
    fn restore_extension_validation() {
        assert!(has_db_extension(Path::new("backup.db")));
        assert!(has_db_extension(Path::new("backup.DB")));
        assert!(!has_db_extension(Path::new("backup.txt")));
        assert!(!has_db_extension(Path::new("backup")));
        assert!(!has_db_extension(Path::new("backup.db.txt")));

        let missing = temp_restore_path("missing.db");
        assert_eq!(
            validate_restore_source(&missing).unwrap_err(),
            "RESTORE_FILE_NOT_FOUND"
        );

        let txt = temp_restore_path("note.txt");
        std::fs::write(&txt, b"isi").unwrap();
        let result = validate_restore_source(&txt);
        let _ = std::fs::remove_file(&txt);
        assert_eq!(result.unwrap_err(), "RESTORE_INVALID_EXTENSION");
    }

    #[test]
    fn restore_rejects_corrupt_file() {
        let corrupt = temp_restore_path("corrupt.db");
        std::fs::write(&corrupt, b"bukan file database sqlite").unwrap();
        let result = tauri::async_runtime::block_on(check_integrity(&corrupt));
        let _ = std::fs::remove_file(&corrupt);
        let err = result.unwrap_err();
        assert!(err.starts_with("INTEGRITY_FAILED"), "err: {err}");
    }

    #[test]
    fn restore_accepts_valid_sqlite_file() {
        let valid = temp_restore_path("valid.db");
        let result = tauri::async_runtime::block_on(async {
            let options = SqliteConnectOptions::new()
                .filename(&valid)
                .create_if_missing(true);
            let mut conn = SqliteConnection::connect_with(&options)
                .await
                .map_err(|e| e.to_string())?;
            sqlx::query("CREATE TABLE t (id INTEGER)")
                .execute(&mut conn)
                .await
                .map_err(|e| e.to_string())?;
            conn.close().await.ok();
            check_integrity(&valid).await
        });
        let _ = std::fs::remove_file(&valid);
        assert!(result.is_ok(), "result: {result:?}");
    }

    #[test]
    fn is_same_file_detects_same_and_different() {
        let a = temp_restore_path("same_a.db");
        let b = temp_restore_path("same_b.db");
        std::fs::write(&a, b"a").unwrap();
        std::fs::write(&b, b"b").unwrap();
        assert!(is_same_file(&a, &a));
        assert!(!is_same_file(&a, &b));
        let _ = std::fs::remove_file(&a);
        let _ = std::fs::remove_file(&b);
    }

    #[test]
    fn replace_file_safe_overwrites_existing() {
        let final_path = temp_restore_path("replace_final.db");
        let tmp_path = temp_restore_path("replace_tmp.db");
        std::fs::write(&final_path, b"lama").unwrap();
        std::fs::write(&tmp_path, b"baru").unwrap();
        replace_file_safe(&tmp_path, &final_path).unwrap();
        assert_eq!(std::fs::read(&final_path).unwrap(), b"baru");
        assert!(!tmp_path.exists());
        let _ = std::fs::remove_file(&final_path);
        let _ = std::fs::remove_file(sidecar_path(&final_path, ".prev.tmp"));
    }
}
