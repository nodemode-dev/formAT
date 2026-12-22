//! Linux's "Use the desktop's titlebar" setting, kept in the app's config folder so the shell builds each window with the
//! right frame before it is shown; the page only changes it when the person flips the setting.

use std::path::PathBuf;

use tauri::{AppHandle, Manager, Runtime};

const FILE: &str = "titlebar.json";

fn file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|dir| dir.join(FILE))
}

pub fn desktop<R: Runtime>(app: &AppHandle<R>) -> bool {
    cfg!(target_os = "linux")
        && file(app)
            .and_then(|path| std::fs::read_to_string(path).ok())
            .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
            .and_then(|value| value.get("desktop").and_then(|on| on.as_bool()))
            .unwrap_or(false)
}

pub fn decorated<R: Runtime>(app: &AppHandle<R>) -> bool {
    cfg!(target_os = "macos") || desktop(app)
}

pub fn script<R: Runtime>(app: &AppHandle<R>) -> String {
    format!("window.__FORMAT_TITLEBAR = {:?};", if desktop(app) { "desktop" } else { "own" })
}

#[tauri::command]
pub fn titlebar_get<R: Runtime>(app: AppHandle<R>) -> bool {
    desktop(&app)
}

#[tauri::command]
pub fn titlebar_set<R: Runtime>(app: AppHandle<R>, desktop: bool) -> Result<bool, String> {
    if !cfg!(target_os = "linux") {
        return Ok(false);
    }
    if let Some(path) = file(&app) {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        std::fs::write(&path, format!("{{\"desktop\":{desktop}}}")).map_err(|e| e.to_string())?;
    }
    Ok(desktop)
}
