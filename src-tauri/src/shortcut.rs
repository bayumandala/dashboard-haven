use crate::{runtime::RuntimeStatus, window};
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{
    Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState,
};

pub fn summon_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyK)
}

pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, shortcut, event| {
            if shortcut == &summon_shortcut() && event.state() == ShortcutState::Pressed {
                window::show_main(app, true);
            }
        })
        .build()
}

pub fn register(app: &AppHandle) {
    let result = app.global_shortcut().register(summon_shortcut());
    let state = app.state::<RuntimeStatus>();
    match result {
        Ok(()) => state.set_global_shortcut(true, None),
        Err(e) => {
            eprintln!("shortcut: failed to register Ctrl+Alt+K: {e}");
            state.set_global_shortcut(false, Some(e.to_string()));
        }
    }
}
