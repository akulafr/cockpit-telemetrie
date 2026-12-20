// Relais local : sert l'interface et la dernière trame de télémétrie aux appareils du réseau local
// (téléphone, tablette, Steam Deck), en lecture seule et protégé par un code d'accès.
//
// Ajout à l'app : ce module n'existe pas dans le Telemetry Viewer d'origine. Il ne parle jamais au jeu :
// il ne fait que relire la trame que l'app a déjà reçue. Désactivé tant que le joueur ne l'active pas.
//
// Prévu pour évoluer : l'API est versionnée (/api/v1) et le code d'accès est vérifié par une couche
// commune à toutes les routes /api/v1. Une future route d'action (POST /api/v1/action) en hériterait
// sans rien changer d'autre. Aucune route d'action n'existe aujourd'hui.

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::extract::{Query, Request, State};
use axum::middleware::{self, Next};
use axum::http::{header, HeaderMap, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use rust_embed::RustEmbed;
use serde::{Deserialize, Serialize};
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;

use crate::grpc::{lock_frame, LatestFrame};

/// L'interface construite (dossier dist), embarquée dans l'exe.
#[derive(RustEmbed)]
#[folder = "../dist"]
struct Assets;

#[derive(Default)]
pub struct Relay {
    running: Option<(CancellationToken, u16, String)>,
}

pub type SharedRelay = Arc<Mutex<Relay>>;

#[derive(Serialize, Clone)]
pub struct RelayInfo {
    pub running: bool,
    pub port: u16,
    pub code: String,
    pub urls: Vec<String>,
}

#[derive(Clone)]
struct Ctx {
    code: Arc<String>,
    latest: LatestFrame,
}

#[derive(Deserialize)]
struct CodeQuery {
    code: Option<String>,
}

/// Nouveau code d'accès à 6 chiffres.
pub fn new_code() -> String {
    format!("{:06}", rand::random_range(0..1_000_000u32))
}

/// Adresses IPv4 du PC sur le réseau local (192.168.x.x, 10.x.x.x, 172.16-31.x.x).
fn lan_urls(port: u16) -> Vec<String> {
    let mut ips: Vec<Ipv4Addr> = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|i| match i.ip() {
            IpAddr::V4(v4) if !v4.is_loopback() && !v4.is_link_local() => Some(v4),
            _ => None,
        })
        .collect();
    // Les adresses privées d'abord (les plus probables pour un réseau domestique).
    ips.sort_by_key(|ip| !ip.is_private());
    ips.dedup();
    ips.into_iter().map(|ip| format!("http://{ip}:{port}")).collect()
}

fn code_ok(ctx: &Ctx, headers: &HeaderMap, q: &CodeQuery) -> bool {
    let given = headers
        .get("x-code")
        .and_then(|v| v.to_str().ok())
        .map(str::to_owned)
        .or_else(|| q.code.clone())
        .unwrap_or_default();
    given.trim() == ctx.code.as_str()
}

/// Couche commune à toute l'API : refuse toute requête sans le bon code d'accès.
async fn require_code(State(ctx): State<Ctx>, Query(q): Query<CodeQuery>, req: Request, next: Next) -> Response {
    if !code_ok(&ctx, req.headers(), &q) {
        // Petit délai pour rendre inutile un essai de tous les codes.
        tokio::time::sleep(Duration::from_millis(600)).await;
        return (StatusCode::UNAUTHORIZED, "Code d'accès incorrect").into_response();
    }
    next.run(req).await
}

/// Ce que ce relais sait faire. Un client futur vérifiera "actions" avant d'afficher des boutons.
async fn api_info() -> Response {
    Json(serde_json::json!({ "api": 1, "app": env!("CARGO_PKG_VERSION"), "actions": false })).into_response()
}

async fn api_frame(State(ctx): State<Ctx>) -> Response {
    let frame = lock_frame(&ctx.latest).clone();
    ([(header::CACHE_CONTROL, "no-store")], Json(frame)).into_response()
}

async fn static_file(uri: Uri) -> Response {
    let path = uri.path().trim_start_matches('/');
    let path = if path.is_empty() { "index.html" } else { path };
    match Assets::get(path).or_else(|| Assets::get("index.html")) {
        Some(file) => {
            let mime = file.metadata.mimetype().to_owned();
            let cache = if path.starts_with("assets/") { "public, max-age=86400" } else { "no-cache" };
            Response::builder()
                .header(header::CONTENT_TYPE, mime)
                .header(header::CACHE_CONTROL, cache)
                .header("x-content-type-options", "nosniff")
                .body(Body::from(file.data.into_owned()))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
        }
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

/// Démarre (ou redémarre) le relais sur toutes les interfaces, au port donné.
pub async fn start(relay: &SharedRelay, latest: &LatestFrame, port: u16, code: String) -> Result<RelayInfo, String> {
    stop(relay).await;
    if code.len() != 6 || !code.chars().all(|c| c.is_ascii_digit()) {
        return Err("Le code d'accès doit faire 6 chiffres.".into());
    }
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .map_err(|e| format!("Impossible d'ouvrir le port {port} : {e}. Essaie un autre port."))?;

    let ctx = Ctx { code: Arc::new(code.clone()), latest: Arc::clone(latest) };
    let api = Router::new()
        .route("/info", get(api_info))
        .route("/frame", get(api_frame))
        .route_layer(middleware::from_fn_with_state(ctx.clone(), require_code));
    let app = Router::new()
        .nest("/api/v1", api)
        .fallback(get(static_file))
        .with_state(ctx);

    let token = CancellationToken::new();
    let stop_token = token.clone();
    tokio::spawn(async move {
        let _ = axum::serve(listener, app)
            .with_graceful_shutdown(async move { stop_token.cancelled().await })
            .await;
    });
    relay.lock().await.running = Some((token, port, code.clone()));
    Ok(RelayInfo { running: true, port, code, urls: lan_urls(port) })
}

pub async fn stop(relay: &SharedRelay) {
    if let Some((token, _, _)) = relay.lock().await.running.take() {
        token.cancel();
    }
}

pub async fn status(relay: &SharedRelay) -> RelayInfo {
    match &relay.lock().await.running {
        Some((_, port, code)) => RelayInfo { running: true, port: *port, code: code.clone(), urls: lan_urls(*port) },
        None => RelayInfo { running: false, port: 0, code: String::new(), urls: vec![] },
    }
}
