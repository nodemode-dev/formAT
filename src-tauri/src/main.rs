#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashMap;
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use tauri::webview::{DownloadEvent, NewWindowResponse, PermissionKind, PermissionResponse};
use tauri::{Manager, RunEvent, Theme, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;
use tauri_plugin_updater::UpdaterExt;

mod browser_menu;
#[cfg(target_os = "linux")]
mod desktop_entry;
mod engine_start;
mod reveal;
#[cfg(target_os = "linux")]
mod system_wayland;
mod titlebar;
mod ui_scale;
mod window_store;
mod windows;
#[cfg(windows)]
mod win_job;

struct Backend(Mutex<Option<CommandChild>>);

const FALLBACK_LOGICAL: (f64, f64) = (1440.0, 900.0);
const MIN_LOGICAL: (f64, f64) = (960.0, 620.0);
const SCREEN_FRACTION: f64 = 0.88;
const LOG_TAIL: usize = 40;
#[cfg(target_os = "linux")]
const DESKTOP: desktop_entry::Spec = desktop_entry::Spec {
    id: "ai.nodemode.format",
    name: "FormAT",
    comment: "A chat and agent workspace for the Claude API with artifacts, projects, a real terminal and an MCP server.",
    categories: "Development;Utility;",
};

#[cfg(target_os = "linux")]
#[tauri::command]
fn desktop_entry_status(app: tauri::AppHandle, state: tauri::State<'_, desktop_entry::DesktopEntry>) -> desktop_entry::Status {
    desktop_entry::status(&app, &state, &DESKTOP)
}

#[cfg(target_os = "linux")]
#[tauri::command]
fn desktop_entry_set(app: tauri::AppHandle, on: bool) -> Result<desktop_entry::Outcome, String> {
    desktop_entry::set_enabled(&app, &DESKTOP, on)
}

#[cfg(not(target_os = "linux"))]
#[derive(serde::Serialize)]
struct NoDesktopEntry {
    outcome: &'static str,
    appimage: bool,
    enabled: bool,
    path: &'static str,
}

#[cfg(not(target_os = "linux"))]
const NO_DESKTOP_ENTRY: NoDesktopEntry = NoDesktopEntry { outcome: "none", appimage: false, enabled: false, path: "" };

#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn desktop_entry_status() -> NoDesktopEntry {
    NO_DESKTOP_ENTRY
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn desktop_entry_set(on: bool) -> NoDesktopEntry {
    let _ = on;
    NO_DESKTOP_ENTRY
}

fn kill_backend(handle: &tauri::AppHandle) {
    let child = handle.state::<Backend>().0.lock().ok().and_then(|mut slot| slot.take());
    if let Some(child) = child {
        #[cfg(unix)]
        {
            let pid = child.pid().to_string();
            let signal = |sig: &str| {
                std::process::Command::new("kill")
                    .args([sig, pid.as_str()])
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .status()
                    .is_ok_and(|s| s.success())
            };
            if signal("-TERM") {
                for _ in 0..30 {
                    std::thread::sleep(std::time::Duration::from_millis(50));
                    if !signal("-0") {
                        return;
                    }
                }
            }
        }
        #[cfg(windows)]
        win_job::end();
        let _ = child.kill();
    }
}

fn engine_log_path(handle: &tauri::AppHandle) -> Option<PathBuf> {
    handle.path().app_log_dir().ok().map(|dir| dir.join("engine.log"))
}

fn engine_log(handle: &tauri::AppHandle) -> Option<std::fs::File> {
    let path = engine_log_path(handle)?;
    std::fs::create_dir_all(path.parent()?).ok()?;
    std::fs::File::create(path).ok()
}

fn engine_failed(handle: &tauri::AppHandle, message: &str) {
    let place = engine_log_path(handle).map(|p| format!("\n\nThe engine's log is at:\n{}", p.display())).unwrap_or_default();
    handle
        .dialog()
        .message(format!("{message}{place}"))
        .title("FormAT")
        .kind(MessageDialogKind::Error)
        .blocking_show();
    if let Some(splash) = handle.get_webview_window("splash") {
        let _ = splash.hide();
    }
    kill_backend(handle);
    handle.exit(1);
}

fn focus_running(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window("splash").or_else(|| app.get_webview_window("main")) else { return };
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

fn check_for_updates(handle: tauri::AppHandle) {
    let configured = handle
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|updater| updater.get("pubkey"))
        .and_then(|key| key.as_str())
        .map_or(false, |key| !key.is_empty());
    if !configured {
        return;
    }
    tauri::async_runtime::spawn(async move {
        let Ok(updater) = handle.updater() else { return };
        let Ok(Some(update)) = updater.check().await else { return };
        let install = handle
            .dialog()
            .message(format!("FormAT {} is available. Install it and restart?", update.version))
            .title("Update available")
            .buttons(MessageDialogButtons::OkCancel)
            .blocking_show();
        if install && update.download_and_install(|_, _| {}, || {}).await.is_ok() {
            kill_backend(&handle);
            handle.restart();
        }
    });
}

fn is_engine(url: &Url, port: u16) -> bool {
    matches!(url.host_str(), Some("127.0.0.1") | Some("localhost")) && url.port_or_known_default() == Some(port)
}

fn unique_in(dir: &PathBuf, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
        return first;
    }
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 => (&name[..i], &name[i..]),
        _ => (name, ""),
    };
    (1..1000)
        .map(|n| dir.join(format!("{stem} ({n}){ext}")))
        .find(|p| !p.exists())
        .unwrap_or(first)
}

fn open_main(handle: &tauri::AppHandle, port: u16, key: &str) {
    let url: Url = format!("http://127.0.0.1:{port}/").parse().expect("loopback url");
    let (width, height) = handle
        .primary_monitor()
        .ok()
        .flatten()
        .map(|monitor| {
            let size = monitor.size();
            let scale = monitor.scale_factor();
            ((size.width as f64 / scale) * SCREEN_FRACTION, (size.height as f64 / scale) * SCREEN_FRACTION)
        })
        .unwrap_or(FALLBACK_LOGICAL);
    let nav = handle.clone();
    let popup = handle.clone();
    let saver = handle.clone();
    let pending: Arc<Mutex<HashMap<String, PathBuf>>> = Arc::new(Mutex::new(HashMap::new()));
    handle.manage(windows::Engine { port, key: key.to_owned() });
    let built = WebviewWindowBuilder::new(handle, "main", WebviewUrl::External(url))
        .title("FormAT")
        .initialization_script(window_store::script(handle, &format!("http://127.0.0.1:{port}")))
        .initialization_script(titlebar::script(handle))
        .initialization_script(format!(
            "if (window.location.origin === {:?}) {{ window.__FORMAT_WINDOW_KEY = {:?}; }}",
            format!("http://127.0.0.1:{port}"),
            key
        ))
        .initialization_script_for_all_frames(browser_menu::FRAMES)
        .visible(reveal::BUILD_VISIBLE)
        .inner_size(width.max(MIN_LOGICAL.0), height.max(MIN_LOGICAL.1))
        .min_inner_size(MIN_LOGICAL.0, MIN_LOGICAL.1)
        .center()
        .theme(Some(Theme::Dark))
        .decorations(titlebar::decorated(handle))
        .background_color(reveal::BACKGROUND)
        .disable_drag_drop_handler()
        .on_navigation(move |target| {
            if is_engine(target, port) || matches!(target.scheme(), "about" | "blob" | "data") {
                return true;
            }
            if matches!(target.scheme(), "http" | "https" | "mailto") {
                let _ = nav.opener().open_url(target.as_str(), None::<&str>);
            }
            false
        })
        .on_new_window(move |target, _features| {
            if matches!(target.scheme(), "http" | "https" | "mailto") {
                let _ = popup.opener().open_url(target.as_str(), None::<&str>);
            }
            NewWindowResponse::Deny
        })
        .on_download(move |_webview, event| match event {
            DownloadEvent::Requested { url, destination } => {
                let Some(dir) = saver.path().download_dir().ok().or_else(|| saver.path().home_dir().ok().map(|h| h.join("Downloads"))) else {
                    return true;
                };
                let _ = std::fs::create_dir_all(&dir);
                let name = destination
                    .file_name()
                    .and_then(|n| n.to_str())
                    .filter(|n| !n.is_empty())
                    .map(str::to_owned)
                    .or_else(|| url.path_segments().and_then(|mut s| s.next_back()).filter(|n| !n.is_empty()).map(str::to_owned))
                    .unwrap_or_else(|| "download".into());
                let target = unique_in(&dir, &name);
                pending.lock().unwrap().insert(url.to_string(), target.clone());
                *destination = target;
                true
            }
            DownloadEvent::Finished { url, success, .. } => {
                let saved = pending.lock().unwrap().remove(url.as_str());
                if let (true, Some(path)) = (success, saved) {
                    let _ = saver.opener().reveal_item_in_dir(path);
                }
                true
            }
            _ => true,
        })
        .on_permission_request(|_webview, kind| match kind {
            PermissionKind::Microphone => PermissionResponse::Allow,
            _ => PermissionResponse::Default,
        })
        .build();
    match built {
        Ok(window) => {
            reveal::conceal(&window);
            windows::register_quick_entry(handle);
        }
        Err(err) => engine_failed(handle, &format!("FormAT could not open its window ({err}).")),
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    system_wayland::use_system_wayland();
    reveal::mark_launch();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| focus_running(app)))
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(windows::quick_entry_plugin())
        .manage(Backend(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![reveal::app_ready, desktop_entry_status, desktop_entry_set, ui_scale::ui_scale_get, ui_scale::ui_scale_set, titlebar::titlebar_get, titlebar::titlebar_set, window_store::window_store_set, windows::open_chat_window, windows::open_app_window])
        .on_page_load(|webview, _payload| {
            if webview.label() != "splash" {
                ui_scale::apply(webview);
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();
            #[cfg(target_os = "linux")]
            {
                app.manage(desktop_entry::DesktopEntry::default());
                desktop_entry::sync(&handle, &DESKTOP);
            }
            reveal::round_splash(&handle);
            let spawned = app.shell().sidecar("format-engine").and_then(|command| {
                command
                    .env("FORMAT_DESKTOP", "1")
                    .env(engine_start::SHELL_ENV, std::process::id().to_string())
                    .env("FORMAT_WINDOW_KEY_STDOUT", "1")
                    .spawn()
            });
            let (mut rx, child) = match spawned {
                Ok(started) => started,
                Err(err) => {
                    if let Some(mut file) = engine_log(&handle) {
                        let _ = writeln!(file, "the engine could not be started: {err}");
                    }
                    tauri::async_runtime::spawn(async move {
                        engine_failed(&handle, &format!("FormAT could not start its engine ({err}).\n\nReinstalling FormAT usually fixes this."));
                    });
                    return Ok(());
                }
            };
            #[cfg(windows)]
            win_job::hold_pid(child.pid());
            app.state::<Backend>().0.lock().unwrap().replace(child);

            tauri::async_runtime::spawn(async move {
                let pattern = regex::Regex::new(r"Uvicorn running on http://127\.0\.0\.1:(\d+)").unwrap();
                let mut log = engine_log(&handle);
                let mut tail: Vec<String> = Vec::new();
                let key_pattern = regex::Regex::new(r"format-window-key: ([A-Za-z0-9_-]{32,})").unwrap();
                let mut address_at: Option<std::time::Instant> = None;
                let mut port: Option<u16> = None;
                let mut key: Option<String> = None;
                let mut opened = false;
                let started_at = std::time::Instant::now();
                let mut failure = engine_start::Failure::Stopped(None);
                loop {
                    let event = if opened {
                        match rx.recv().await {
                            Some(event) => event,
                            None => break,
                        }
                    } else {
                        let closed = rx.is_closed();
                        match rx.try_recv() {
                            Ok(event) => event,
                            Err(_) if closed => break,
                            Err(_) => match engine_start::overdue(port.is_some(), started_at.elapsed(), address_at.map(|at| at.elapsed())) {
                                Some(wait) => {
                                    failure = engine_start::Failure::TimedOut(wait);
                                    break;
                                }
                                None => {
                                    let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(std::time::Duration::from_millis(20))).await;
                                    continue;
                                }
                            },
                        }
                    };
                    let line = match event {
                        CommandEvent::Stdout(bytes) => {
                            let text = String::from_utf8_lossy(&bytes).into_owned();
                            if key.is_none() {
                                key = key_pattern.captures(&text).map(|found| found[1].to_string());
                                if key.is_some() {
                                    String::new()
                                } else {
                                    text
                                }
                            } else {
                                text
                            }
                        }
                        CommandEvent::Stderr(bytes) => String::from_utf8_lossy(&bytes).into_owned(),
                        CommandEvent::Terminated(status) => {
                            if !opened {
                                tail.push(format!("engine exited ({:?})", status.code));
                                failure = engine_start::Failure::Stopped(status.code);
                            }
                            break;
                        }
                        _ => continue,
                    };
                    if let Some(file) = log.as_mut() {
                        let _ = file.write_all(line.as_bytes());
                        let _ = file.flush();
                    }
                    if !opened && !line.is_empty() {
                        tail.push(line.trim_end().to_owned());
                        if tail.len() > LOG_TAIL {
                            tail.remove(0);
                        }
                        if let Some(captures) = pattern.captures(&line) {
                            port = captures[1].parse().ok();
                            if port.is_some() {
                                address_at.get_or_insert_with(std::time::Instant::now);
                            }
                        }
                    }
                    if let (false, Some(found), Some(value)) = (opened, port, key.as_deref()) {
                        opened = true;
                        open_main(&handle, found, value);
                        check_for_updates(handle.clone());
                    }
                }
                if !opened {
                    engine_failed(&handle, &engine_start::message(&failure, &tail));
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("tauri app should build");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            kill_backend(handle);
        }
    });
}
