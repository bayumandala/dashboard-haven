use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, Manager, Window, WindowEvent};
use tauri_plugin_notification::NotificationExt;

static HINT_SHOWN: AtomicBool = AtomicBool::new(false);

pub fn on_window_event(w: &Window, e: &WindowEvent) {
    if w.label() != "main" {
        return;
    }
    if let WindowEvent::CloseRequested { api, .. } = e {
        api.prevent_close();
        let _ = w.hide();
        if !HINT_SHOWN.swap(true, Ordering::SeqCst) {
            let _ = w
                .app_handle()
                .notification()
                .builder()
                .title("Haven tetap berjalan di tray")
                .body("Klik kanan ikon tray → Quit untuk keluar penuh.")
                .show();
        }
    }
}

pub fn show_main(app: &AppHandle, summon_capture: bool) {
    let Some(window) = app.get_webview_window("main") else {
        eprintln!("show_main: window 'main' not found");
        return;
    };

    if let Err(e) = window.unminimize() {
        eprintln!("show_main: unminimize failed: {e}");
    }
    if let Err(e) = window.show() {
        eprintln!("show_main: show failed: {e}");
    }
    if let Err(e) = window.set_focus() {
        eprintln!("show_main: set_focus failed: {e}");
    }

    if summon_capture
        && let Err(e) = app.emit_to("main", "quick-capture://summon", ())
    {
        eprintln!("show_main: emit quick-capture://summon failed: {e}");
    }
}
