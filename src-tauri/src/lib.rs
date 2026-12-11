mod paths;
mod runtime;
mod shortcut;
mod window;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(shortcut::plugin())
        .manage(runtime::RuntimeStatus::default())
        .setup(|app| {
            let _ = paths::db_path(app.handle())?;
            shortcut::register(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            paths::get_app_paths,
            runtime::get_runtime_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
