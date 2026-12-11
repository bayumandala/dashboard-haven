mod paths;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .setup(|app| {
            paths::data_dir(app.handle())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![paths::get_app_paths])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
