use tauri::{AppHandle, Emitter, Manager};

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
