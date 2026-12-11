mod paths;
mod runtime;
mod shortcut;
mod timer;
mod window;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(shortcut::plugin())
        .manage(runtime::RuntimeStatus::default())
        .manage(timer::TimerState::default())
        .setup(|app| {
            let _ = paths::db_path(app.handle())?;
            shortcut::register(app.handle());
            timer::spawn_ticker(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            paths::get_app_paths,
            runtime::get_runtime_status,
            timer::timer_sync
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
