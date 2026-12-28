use std::sync::atomic::{AtomicU32, Ordering};

use tauri::{Manager, Theme, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tauri_plugin_opener::OpenerExt;

use crate::reveal;

pub struct Engine {
    pub port: u16,
    pub key: String,
}

static NEXT: AtomicU32 = AtomicU32::new(1);

pub const QUICK_ENTRY: &str = "CommandOrControl+Shift+Space";

fn engine_page(port: u16, path: &str) -> Result<Url, String> {
    if !path.starts_with('/') || path.starts_with("//") {
        return Err("the path must start with a single /".into());
    }
    format!("http://127.0.0.1:{port}{path}").parse().map_err(|err| format!("{err}"))
}

fn build(app: &tauri::AppHandle, label: &str, url: Url, title: &str, with_key: bool, size: (f64, f64)) -> Result<(), String> {
    let engine = app.state::<Engine>();
    let port = engine.port;
    let origin = format!("http://127.0.0.1:{port}");
    let nav = app.clone();
    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::External(url))
        .title(title)
        .inner_size(size.0, size.1)
        .min_inner_size(420.0, 320.0)
        .theme(Some(Theme::Dark))
        .decorations(crate::titlebar::decorated(app) || label.starts_with("app-"))
        .background_color(reveal::BACKGROUND)
        .disable_drag_drop_handler()
        .initialization_script_for_all_frames(crate::browser_menu::FRAMES)
        .on_navigation(move |target| {
            if target.as_str().starts_with(&origin) || matches!(target.scheme(), "about" | "blob" | "data") {
                return true;
            }
            if matches!(target.scheme(), "http" | "https" | "mailto") {
                let _ = nav.opener().open_url(target.as_str(), None::<&str>);
            }
            false
        });
    if with_key {
        builder = builder.initialization_script(crate::titlebar::script(app)).initialization_script(format!(
            // Windows runs this in subframes too, and a sandboxed frame still reports the engine's location.origin.
            "if (window === window.top && window.location.origin === {:?}) {{ window.__FORMAT_WINDOW_KEY = {:?}; }}",
            format!("http://127.0.0.1:{port}"),
            engine.key
        ));
    }
    builder.build().map(|_| ()).map_err(|err| format!("{err}"))
}

#[tauri::command]
pub fn open_chat_window(app: tauri::AppHandle, conversation: String, title: String) -> Result<(), String> {
    if conversation.is_empty() || !conversation.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("not a chat id".into());
    }
    let port = app.state::<Engine>().port;
    let url = engine_page(port, &format!("/#open={conversation}"))?;
    let label = format!("chat-{}", NEXT.fetch_add(1, Ordering::Relaxed));
    build(&app, &label, url, &title, true, (1100.0, 780.0))
}

#[tauri::command]
pub fn open_app_window(app: tauri::AppHandle, artifact: String, title: String) -> Result<(), String> {
    if artifact.is_empty() || !artifact.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("not an artifact id".into());
    }
    let label = format!("app-{artifact}");
    if let Some(open) = app.get_webview_window(&label) {
        let _ = open.unminimize();
        let _ = open.set_focus();
        return Ok(());
    }
    let port = app.state::<Engine>().port;
    let url = engine_page(port, &format!("/api/artifacts/{artifact}/v/0?app=1"))?;
    build(&app, &label, url, &title, true, (960.0, 720.0))
}

pub fn quick_entry_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, _shortcut: &Shortcut, event| {
            if event.state() != ShortcutState::Pressed {
                return;
            }
            let Some(main) = app.get_webview_window("main") else { return };
            let _ = main.unminimize();
            let _ = main.show();
            let _ = main.set_focus();
            let _ = main.eval("window.__formatQuickEntry && window.__formatQuickEntry()");
        })
        .build()
}

pub fn register_quick_entry(app: &tauri::AppHandle) {
    let _ = app.global_shortcut().register(QUICK_ENTRY);
}
