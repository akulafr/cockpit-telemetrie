#![windows_subsystem = "windows"]

// SPDX-FileCopyrightText: Cloud Imperium Games
//
// SPDX-License-Identifier: LicenseRef-StarCitizen-Developer-Terms
//
// Modified: the only game actions are those of actions.rs, sent on a player's click.

mod actions;
mod catalog;
mod gamecfg;
mod gamelog;
mod grpc;
mod lan;
mod lang;
mod maj;
mod position;
mod relay;
mod proto;
mod types;

use std::sync::Arc;
#[cfg_attr(not(windows), allow(unused_imports))]
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, Manager};
use tokio::sync::Mutex;

use grpc::{GrpcClient, LatestFrame, SharedGrpcClient};
use types::JsTelemetryFrame;

#[cfg_attr(not(windows), allow(dead_code))]
static CONSOLE_OPEN: AtomicBool = AtomicBool::new(false);

struct AutoConnect(Option<String>);

const DEFAULT_ADDRESS: &str = "127.0.0.1:2942";

// Any of --endpoint, --host, or --port implies --connect.
fn parse_autoconnect() -> Option<String> {
    let mut connect = false;
    let mut endpoint: Option<String> = None;
    let mut host: Option<String> = None;
    let mut port: Option<String> = None;

    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--connect" | "-c" => connect = true,
            "--endpoint" | "-e" => endpoint = args.next().or(endpoint),
            "--host" => host = args.next().or(host),
            "--port" | "-p" => port = args.next().or(port),
            _ => {}
        }
    }

    let addr = if let Some(e) = endpoint {
        Some(e)
    } else if host.is_some() || port.is_some() {
        Some(format!(
            "{}:{}",
            host.as_deref().unwrap_or("127.0.0.1"),
            port.as_deref().unwrap_or("2942"),
        ))
    } else {
        None
    };

    if connect || addr.is_some() {
        Some(addr.unwrap_or_else(|| DEFAULT_ADDRESS.to_string()))
    } else {
        None
    }
}

#[tauri::command]
fn get_autoconnect(state: tauri::State<'_, AutoConnect>) -> Option<String> {
    state.0.clone()
}

#[tauri::command]
async fn connect(
    app: tauri::AppHandle,
    state: tauri::State<'_, SharedGrpcClient>,
    frame_state: tauri::State<'_, LatestFrame>,
    address: String,
    passphrase: String,
) -> Result<(), String> {
    grpc::connect(app, state.inner(), frame_state.inner(), address, passphrase).await
}

#[tauri::command]
async fn disconnect(
    state: tauri::State<'_, SharedGrpcClient>,
    frame_state: tauri::State<'_, LatestFrame>,
) -> Result<(), String> {
    grpc::disconnect(state.inner(), frame_state.inner()).await;
    Ok(())
}

#[tauri::command]
fn get_field_catalog() -> Vec<catalog::JsFieldDef> {
    catalog::definitions()
}

/// Ouvre la page GitHub du projet dans le navigateur. Adresse fixe : la page ne peut pas en demander une autre.
#[tauri::command]
fn open_repo() -> Result<(), String> {
    let opener = if cfg!(windows) { "explorer" } else { "xdg-open" };
    std::process::Command::new(opener).arg("https://github.com/akulafr/cockpit-telemetrie").spawn().map(|_| ()).map_err(|e| e.to_string())
}

// Modified: the frame is copied, not taken, so the network relay can read it too.
// The frontend skips frames it has already seen by their sequence number.
#[tauri::command]
fn get_latest_frame(state: tauri::State<'_, LatestFrame>) -> Option<JsTelemetryFrame> {
    grpc::lock_frame(state.inner()).clone()
}

// ── Commandes ──

#[tauri::command]
fn commands_enable(enabled: tauri::State<'_, actions::Enabled>, on: bool) {
    enabled.set(on);
}

#[tauri::command]
async fn command_send(
    enabled: tauri::State<'_, actions::Enabled>,
    client: tauri::State<'_, SharedGrpcClient>,
    frame: tauri::State<'_, LatestFrame>,
    command: actions::Command,
) -> Result<actions::Report, String> {
    let link = grpc::live_link(client.inner(), frame.inner()).await;
    Ok(actions::send(enabled.inner(), link, command).await)
}

/// Voyants que le jeu accepte de commander en ce moment.
#[tauri::command]
async fn commands_list(client: tauri::State<'_, SharedGrpcClient>, frame: tauri::State<'_, LatestFrame>) -> Result<Vec<actions::System>, String> {
    let Some(link) = grpc::live_link(client.inner(), frame.inner()).await else { return Ok(Vec::new()) };
    actions::available(&link).await.map_err(|e| e.to_string())
}

/// Position copiée par la commande de chat /showlocation. Le presse-papiers est lu une seule fois, au clic du joueur,
/// et la page ne reçoit que les trois coordonnées : tout autre texte est ignoré, jamais transmis ni journalisé.
#[tauri::command]
fn position_read() -> position::Reading {
    position::read()
}

/// Langue des messages d'erreur et du titre de la fenêtre ("fr" ou "en").
#[tauri::command]
fn set_lang(window: tauri::WebviewWindow, lang: String) -> Result<(), String> {
    lang::set(&lang);
    let title = format!("{} v{}", lang::tr("STARPIT télémétrie", "STARPIT Telemetry"), window.app_handle().package_info().version);
    window.set_title(&title).map_err(|e| e.to_string())
}

// ── Partage sur le réseau local (relais en lecture seule) ──

#[tauri::command]
async fn share_start(
    relay: tauri::State<'_, relay::SharedRelay>,
    latest: tauri::State<'_, LatestFrame>,
    port: u16,
    code: Option<String>,
    id: String,
) -> Result<relay::RelayInfo, String> {
    let code = code.filter(|c| !c.is_empty()).unwrap_or_else(relay::new_code);
    relay::start(relay.inner(), latest.inner(), port, code, id).await
}

#[tauri::command]
async fn share_stop(relay: tauri::State<'_, relay::SharedRelay>) -> Result<(), String> {
    relay::stop(relay.inner()).await;
    Ok(())
}

#[tauri::command]
async fn share_status(relay: tauri::State<'_, relay::SharedRelay>) -> Result<relay::RelayInfo, String> {
    Ok(relay::status(relay.inner()).await)
}

#[tauri::command]
fn share_new_code() -> String {
    relay::new_code()
}

// ── Lecture du partage d'un autre PC ──

/// PC du réseau local dont l'app partage sa télémétrie (environ 1,2 s).
#[tauri::command]
async fn lan_find(relay: tauri::State<'_, relay::SharedRelay>) -> Result<Vec<lan::Peer>, String> {
    Ok(lan::find(relay::own_id(relay.inner()).await).await)
}

#[tauri::command]
async fn lan_get(address: String, route: String, code: String) -> Result<lan::LanResponse, String> {
    lan::get(&address, &route, &code).await
}

// ── Configuration du jeu (user.cfg) ──

#[tauri::command]
async fn game_detect() -> Vec<String> {
    tokio::task::spawn_blocking(gamecfg::detect).await.unwrap_or_default()
}

#[tauri::command]
fn game_cfg_read(dir: String) -> gamecfg::CfgState {
    gamecfg::read_state(&dir)
}

#[tauri::command]
fn game_cfg_write(dir: String, changes: Vec<gamecfg::CfgChange>) -> Result<gamecfg::CfgState, String> {
    gamecfg::write(&dir, &changes)
}

/// Destination choisie sur la carte du jeu et blueprints reçus, lus dans Game.log (lecture seule).
#[tauri::command]
async fn gamelog_read(log: tauri::State<'_, gamelog::Shared>, dir: String) -> Result<gamelog::Reading, String> {
    let log = log.inner().clone();
    tokio::task::spawn_blocking(move || gamelog::read(&log, &dir)).await.map_err(|e| e.to_string())
}

// ── Mise à jour automatique ──

/// Version plus récente disponible, sinon rien. Seul l'exe Windows publié se met à jour.
#[tauri::command]
async fn maj_check(app: tauri::AppHandle, pending: tauri::State<'_, maj::Pending>) -> Result<Option<String>, String> {
    if cfg!(any(not(windows), debug_assertions)) {
        return Ok(None);
    }
    let found = maj::check(&app.package_info().version).await?;
    let version = found.as_ref().map(|u| u.version.clone());
    *pending.0.lock().unwrap_or_else(|e| e.into_inner()) = found;
    Ok(version)
}

/// Télécharge et met en place la version trouvée par maj_check. Elle sert au prochain lancement.
/// Renvoie false si Windows protège le dossier de l'app : la page propose alors maj_authorize.
#[tauri::command]
async fn maj_install(app: tauri::AppHandle, pending: tauri::State<'_, maj::Pending>, blocked: tauri::State<'_, maj::Blocked>, renamed: tauri::State<'_, maj::Renamed>) -> Result<bool, String> {
    let update = pending.0.lock().unwrap_or_else(|e| e.into_inner()).take().ok_or_else(|| lang::tr("aucune mise à jour en attente", "no update pending"))?;
    let data = maj::download(&update).await?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let (from, current) = (exe.clone(), app.package_info().version.clone());
    let (result, update, data) = tokio::task::spawn_blocking(move || (maj::install(&data, &from, &current, &update.version), update, data)).await.map_err(|e| e.to_string())?;
    match result {
        Ok(target) => {
            *renamed.0.lock().unwrap_or_else(|e| e.into_inner()) = (target != exe).then_some(target);
            Ok(true)
        }
        Err(e) if e.denied => {
            *blocked.0.lock().unwrap_or_else(|e| e.into_inner()) = Some((update, data));
            Ok(false)
        }
        Err(e) => Err(e.message),
    }
}

/// Installe la version refusée par maj_install, après la demande d'autorisation de Windows. Seulement au clic du joueur.
/// Renvoie false s'il refuse ; il peut alors réessayer.
#[tauri::command]
async fn maj_authorize(window: tauri::WebviewWindow, blocked: tauri::State<'_, maj::Blocked>, renamed: tauri::State<'_, maj::Renamed>) -> Result<bool, String> {
    let (update, data) = blocked.0.lock().unwrap_or_else(|e| e.into_inner()).take().ok_or_else(|| lang::tr("aucune mise à jour en attente", "no update pending"))?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let (from, current) = (exe.clone(), window.app_handle().package_info().version.clone());
    #[cfg(windows)]
    let owner = window.hwnd().map_or(0, |h| h.0 as isize);
    #[cfg(not(windows))]
    let owner = 0;
    let (result, update, data) = tokio::task::spawn_blocking(move || (maj::install_with_permission(&data, &update, &from, &current, owner), update, data)).await.map_err(|e| e.to_string())?;
    let Some(target) = result? else {
        *blocked.0.lock().unwrap_or_else(|e| e.into_inner()) = Some((update, data));
        return Ok(false);
    };
    *renamed.0.lock().unwrap_or_else(|e| e.into_inner()) = (target != exe).then_some(target);
    Ok(true)
}

/// Relance l'app avec les mêmes arguments.
#[tauri::command]
fn maj_restart(app: tauri::AppHandle, renamed: tauri::State<'_, maj::Renamed>) -> Result<(), String> {
    let target = renamed.0.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let Some(target) = target else { app.restart() };
    std::process::Command::new(target).args(std::env::args_os().skip(1)).spawn().map_err(|e| e.to_string())?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn toggle_console() -> bool {
    #[cfg(windows)]
    {
        use windows::Win32::System::Console::{AllocConsole, FreeConsole, GetConsoleWindow};

        if CONSOLE_OPEN.load(Ordering::Relaxed) {
            unsafe { let _ = FreeConsole(); }
            CONSOLE_OPEN.store(false, Ordering::Relaxed);
            false
        } else {
            let had_console = unsafe { !GetConsoleWindow().is_invalid() };
            if !had_console {
                unsafe { let _ = AllocConsole(); }
            }
            CONSOLE_OPEN.store(true, Ordering::Relaxed);
            eprintln!("[console] Debug console opened");
            true
        }
    }
    #[cfg(not(windows))]
    {
        false
    }
}

fn main() {
    if let Some(code) = maj::run_installer() {
        std::process::exit(code);
    }
    if let Ok(exe) = std::env::current_exe() {
        std::thread::spawn(move || maj::cleanup(&exe));
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .manage(Arc::new(Mutex::new(GrpcClient::new())) as SharedGrpcClient)
        .manage(Arc::new(std::sync::Mutex::new(None::<JsTelemetryFrame>)) as LatestFrame)
        .manage(actions::Enabled::default())
        .manage(AutoConnect(parse_autoconnect()))
        .manage(relay::SharedRelay::default())
        .manage(gamelog::Shared::default())
        .manage(maj::Pending::default())
        .manage(maj::Blocked::default())
        .manage(maj::Renamed::default())
        .invoke_handler(tauri::generate_handler![connect, disconnect, get_latest_frame, commands_enable, command_send, commands_list, position_read, open_repo, toggle_console, get_autoconnect, get_field_catalog, share_start, share_stop, share_status, share_new_code, lan_find, lan_get, game_detect, game_cfg_read, game_cfg_write, gamelog_read, maj_check, maj_install, maj_authorize, maj_restart, set_lang])
        .setup(|app| {
            // Titre de la fenêtre suivi de la version réelle, par exemple « STARPIT télémétrie v1.0.0 ».
            if let Some(window) = app.get_webview_window("main") {
                window.set_title(&format!("{} v{}", window.title()?, app.package_info().version))?;
            }
            position::watch();
            // Fenêtre réduite : la page ne dessine plus et ses minuteurs ralentissent. Ce battement, sans aucune donnée,
            // lui fait relire la dernière trame pour que le journal de session continue.
            let handle = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_secs(1));
                if handle.emit("tick", ()).is_err() {
                    break;
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
