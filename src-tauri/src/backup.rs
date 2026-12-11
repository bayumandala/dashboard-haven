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
    let tmp_str = tmp_path.to_string_lossy().into_owned();

    let vacuum_result = async {
        let options = SqliteConnectOptions::new()
            .filename(&db_path)
            .create_if_missing(false);
        let mut conn = SqliteConnection::connect_with(&options)
            .await
            .map_err(|e| format!("VACUUM_FAILED:{e}"))?;
        sqlx::query("VACUUM INTO ?1")
            .bind(&tmp_str)
            .execute(&mut conn)
            .await
            .map_err(|e| format!("VACUUM_FAILED:{e}"))?;
        conn.close().await.ok();
        Ok::<(), String>(())
    }
    .await;

    if let Err(err) = vacuum_result {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(err);
    }

    let integrity_result = async {
        let options = SqliteConnectOptions::new()
            .filename(&tmp_path)
            .create_if_missing(false);
        let mut conn = SqliteConnection::connect_with(&options)
            .await
            .map_err(|e| format!("INTEGRITY_FAILED:{e}"))?;
        let row = sqlx::query("SELECT * FROM pragma_integrity_check")
            .fetch_one(&mut conn)
            .await
            .map_err(|e| format!("INTEGRITY_FAILED:{e}"))?;
        let value: String = row
            .try_get(0)
            .map_err(|e| format!("INTEGRITY_FAILED:{e}"))?;
        conn.close().await.ok();
        if value == "ok" {
            Ok::<(), String>(())
        } else {
            Err(format!("INTEGRITY_FAILED:{value}"))
        }
    }
    .await;

    if let Err(err) = integrity_result {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(err);
    }

    std::fs::rename(&tmp_path, &final_path).map_err(|e| format!("IO:{e}"))?;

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
}
