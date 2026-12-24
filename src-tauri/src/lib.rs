mod activity_heatmap;
mod agent_telemetry;
mod ai_summary;
mod backup;
mod git_projects;
#[cfg(windows)]
mod google_sync;
#[cfg(windows)]
mod google_sync_snapshot;
mod opencode_stats;
mod outlook;
mod paths;
mod quota;
mod runtime;
mod secrets;
mod shortcut;
mod timer;
mod tray;
mod window;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            window::show_main(app, false)
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(shortcut::plugin())
        .manage(runtime::RuntimeStatus::default())
        .manage(timer::TimerState::default())
        .manage(opencode_stats::OpenCodeStatsCache::default())
        .setup(|app| {
            #[cfg(windows)]
            google_sync::load_profile(app.handle())?;
            let _ = paths::db_path(app.handle())?;
            tray::build(app.handle())?;
            shortcut::register(app.handle());
            timer::spawn_ticker(app.handle().clone());
            Ok(())
        })
        .on_window_event(window::on_window_event)
        .invoke_handler(tauri::generate_handler![
            paths::get_app_paths,
            runtime::get_runtime_status,
            timer::timer_sync,
            backup::backup_database,
            backup::restore_database,
            quota::get_agy_quota,
            outlook::fetch_outlook_emails,
            outlook::open_outlook_email,
            secrets::set_ai_api_key,
            secrets::has_ai_api_key,
            secrets::delete_ai_api_key,
            #[cfg(windows)]
            google_sync::google_sync_status,
            #[cfg(windows)]
            google_sync::google_sign_in,
            #[cfg(windows)]
            google_sync::google_sign_out,
            #[cfg(windows)]
            google_sync::google_sync_now,
            ai_summary::summarize_masked_email,
            opencode_stats::get_opencode_daily_stats,
            git_projects::get_git_repos_status,
            git_projects::fetch_git_repo,
            agent_telemetry::get_agent_telemetry,
            activity_heatmap::get_agent_activity_heatmap
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
