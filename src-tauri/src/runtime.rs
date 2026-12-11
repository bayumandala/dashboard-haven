use serde::Serialize;
use std::sync::Mutex;
use tauri::State;

#[derive(Default)]
struct RuntimeInner {
    global_shortcut_registered: bool,
    global_shortcut_error: Option<String>,
}

#[derive(Default)]
pub struct RuntimeStatus(Mutex<RuntimeInner>);

impl RuntimeStatus {
    pub fn set_global_shortcut(&self, registered: bool, error: Option<String>) {
        let mut inner = self
            .0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        inner.global_shortcut_registered = registered;
        inner.global_shortcut_error = error;
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeStatusDto {
    pub global_shortcut_registered: bool,
    pub global_shortcut_error: Option<String>,
}

#[tauri::command]
pub fn get_runtime_status(state: State<'_, RuntimeStatus>) -> RuntimeStatusDto {
    let inner = state
        .0
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    RuntimeStatusDto {
        global_shortcut_registered: inner.global_shortcut_registered,
        global_shortcut_error: inner.global_shortcut_error.clone(),
    }
}
