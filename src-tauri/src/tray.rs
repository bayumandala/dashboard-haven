use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Wry,
};

pub const TRAY_ID: &str = "main";

pub struct TrayHandles {
    pub toggle: MenuItem<Wry>,
}

pub fn build(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Dashboard", true, None::<&str>)?;
    let toggle =
        MenuItem::with_id(app, "toggle_timer", "Pause Timer", false, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &toggle, &separator, &quit])?;

    app.manage(TrayHandles {
        toggle: toggle.clone(),
    });

    let mut builder =
        TrayIconBuilder::with_id(TRAY_ID).tooltip("Haven — Siap").menu(&menu);
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => crate::window::show_main(app, false),
            "toggle_timer" => {
                let _ = app.emit("tray://toggle-timer", ());
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                match app.get_webview_window("main") {
                    Some(window) if window.is_visible().unwrap_or(false) => {
                        let _ = window.hide();
                    }
                    Some(_) => crate::window::show_main(app, false),
                    None => {}
                }
            }
        })
        .build(app)?;

    Ok(())
}

pub fn update(app: &AppHandle, tooltip: &str, status: &str) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_tooltip(Some(tooltip));
    }
    if let Some(handles) = app.try_state::<TrayHandles>() {
        let text = if status == "paused" {
            "Resume Timer"
        } else {
            "Pause Timer"
        };
        let _ = handles.toggle.set_text(text);
        let _ = handles.toggle.set_enabled(status != "idle");
    }
}
