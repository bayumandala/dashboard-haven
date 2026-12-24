use serde::Serialize;
use std::path::PathBuf;
use tauri::Manager;

pub const DB_FILENAME: &str = "haven.db";

pub fn root_data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

pub fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    #[cfg(windows)]
    if let Some(profile) = app.try_state::<crate::google_sync::Profile>() {
        let dir = profile.directory(app)?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        return Ok(dir);
    }
    root_data_dir(app)
}

pub fn db_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join(DB_FILENAME))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPaths {
    pub data_dir: String,
    pub db_path: String,
}

#[tauri::command]
pub fn get_app_paths(app: tauri::AppHandle) -> Result<AppPaths, String> {
    let dir = data_dir(&app)?;
    let db = dir.join(DB_FILENAME);
    Ok(AppPaths {
        data_dir: dir.to_string_lossy().into_owned(),
        db_path: db.to_string_lossy().into_owned(),
    })
}
