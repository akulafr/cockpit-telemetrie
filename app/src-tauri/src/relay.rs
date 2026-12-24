// Relais local : sert l'interface et la dernière trame de télémétrie aux appareils du réseau local
// (téléphone, tablette, Steam Deck), en lecture seule et protégé par un code d'accès.
//
// Ajout à l'app : ce module n'existe pas dans le Telemetry Viewer d'origine. Il ne parle jamais au jeu :
// il ne fait que relire la trame que l'app a déjà reçue. Désactivé tant que le joueur ne l'active pas.
//
// Prévu pour évoluer : l'API est versionnée (/api/v1) et le code d'accès est vérifié par une couche
// commune à toutes les routes /api/v1. Une future route d'action (POST /api/v1/action) en hériterait
// sans rien changer d'autre. Aucune route d'action n'existe aujourd'hui.

use std::collections::HashMap;
use std::future::IntoFuture;
use std::net::{IpAddr, Ipv4Addr, SocketAddr, UdpSocket};
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::body::Body;
use axum::extract::{ConnectInfo, Query, Request, State};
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
use crate::lan;
use crate::lang::tr;

/// L'interface construite (dossier dist), embarquée dans l'exe.
#[derive(RustEmbed)]
#[folder = "../dist"]
struct Assets;

#[derive(Default)]
pub struct Relay {
    running: Option<Running>,
}

struct Running {
    token: CancellationToken,
    task: tokio::task::JoinHandle<()>,
    port: u16,
    code: String,
    id: String,
    discoverable: bool,
}

impl Running {
    fn info(&self) -> RelayInfo {
        RelayInfo {
            running: true,
            port: self.port,
            code: self.code.clone(),
            urls: lan_urls(self.port),
            name: lan::computer_name(),
            discoverable: self.discoverable,
        }
    }
}

/// Essais de code ratés par appareil : au-delà de MAX_FAILS, l'appareil attend BLOCK.
const MAX_FAILS: u32 = 8;
const BLOCK: Duration = Duration::from_secs(60);
type Fails = Arc<std::sync::Mutex<HashMap<IpAddr, (u32, Instant)>>>;

pub type SharedRelay = Arc<Mutex<Relay>>;

#[derive(Serialize, Clone)]
pub struct RelayInfo {
    pub running: bool,
    pub port: u16,
    pub code: String,
    pub urls: Vec<String>,
    /// Nom sous lequel l'app d'un autre PC trouve celui-ci.
    pub name: String,
    /// Faux si le port de recherche est déjà pris : le partage marche, mais il faut taper l'adresse.
    pub discoverable: bool,
}

#[derive(Clone)]
struct Ctx {
    code: Arc<String>,
    latest: LatestFrame,
    fails: Fails,
}

#[derive(Deserialize)]
struct CodeQuery {
    code: Option<String>,
}

/// Nouveau code d'accès à 6 chiffres.
pub fn new_code() -> String {
    format!("{:06}", rand::random_range(0..1_000_000u32))
}

/// Adresse du PC sur la carte réseau qui mène à Internet : la bonne pour un téléphone sur la même box.
/// Un "connect" UDP choisit seulement la route, aucun paquet n'est envoyé.
fn main_ip() -> Option<IpAddr> {
    let s = UdpSocket::bind("0.0.0.0:0").ok()?;
    s.connect("192.0.2.1:9").ok()?;
    s.local_addr().ok().map(|a| a.ip())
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
    // La carte réseau principale d'abord (avant les cartes virtuelles : WSL, VPN…), puis les adresses privées.
    let main = main_ip();
    ips.sort_by_key(|ip| (Some(IpAddr::V4(*ip)) != main, !ip.is_private(), *ip));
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
async fn require_code(
    State(ctx): State<Ctx>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    Query(q): Query<CodeQuery>,
    req: Request,
    next: Next,
) -> Response {
    let ip = peer.ip();
    let blocked = {
        let mut f = ctx.fails.lock().unwrap_or_else(|e| e.into_inner());
        f.retain(|_, (_, at)| at.elapsed() < BLOCK);
        f.get(&ip).is_some_and(|(n, _)| *n >= MAX_FAILS)
    };
    if blocked {
        return (StatusCode::TOO_MANY_REQUESTS, "Trop d'essais, attends une minute").into_response();
    }
    if !code_ok(&ctx, req.headers(), &q) {
        {
            let mut f = ctx.fails.lock().unwrap_or_else(|e| e.into_inner());
            let e = f.entry(ip).or_insert((0, Instant::now()));
            *e = (e.0 + 1, Instant::now());
        }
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
/// `id` : identifiant stable de cette app, pour que les autres PC la retrouvent si son adresse change.
pub async fn start(relay: &SharedRelay, latest: &LatestFrame, port: u16, code: String, id: String) -> Result<RelayInfo, String> {
    stop(relay).await;
    if code.len() != 6 || !code.chars().all(|c| c.is_ascii_digit()) {
        return Err(tr("Le code d'accès doit faire 6 chiffres.", "The access code must have 6 digits.").into());
    }
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .map_err(|e| {
            tr(
                format!("Impossible d'ouvrir le port {port} : {e}. Essaie un autre port."),
                format!("Cannot open port {port}: {e}. Try another port."),
            )
        })?;

    let search = tokio::net::UdpSocket::bind((Ipv4Addr::UNSPECIFIED, lan::DISCOVERY_PORT))
        .await
        .inspect_err(|e| eprintln!("[lan] Port de recherche indisponible : {e}"))
        .ok();
    let discoverable = search.is_some();

    let ctx = Ctx { code: Arc::new(code.clone()), latest: Arc::clone(latest), fails: Fails::default() };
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
    let search_id = id.clone();
    let task = tokio::spawn(async move {
        let serve = axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>())
            .with_graceful_shutdown(async move { stop_token.cancelled().await })
            .into_future();
        let search = async {
            match search {
                Some(socket) => lan::answer(socket, search_id, lan::computer_name(), port).await,
                None => std::future::pending().await,
            }
        };
        // La recherche s'arrête avec le partage, et son port est libéré en même temps.
        tokio::select! {
            _ = serve => {}
            () = search => {}
        }
    });
    let running = Running { token, task, port, code, id, discoverable };
    let info = running.info();
    relay.lock().await.running = Some(running);
    Ok(info)
}

pub async fn stop(relay: &SharedRelay) {
    let running = relay.lock().await.running.take();
    if let Some(mut r) = running {
        r.token.cancel();
        // Attendre la fermeture libère le port : sinon « Nouveau code » échoue avec « port déjà utilisé ».
        if tokio::time::timeout(Duration::from_secs(1), &mut r.task).await.is_err() {
            r.task.abort();
            let _ = r.task.await;
        }
    }
}

pub async fn status(relay: &SharedRelay) -> RelayInfo {
    match &relay.lock().await.running {
        Some(r) => r.info(),
        None => RelayInfo { running: false, port: 0, code: String::new(), urls: vec![], name: lan::computer_name(), discoverable: false },
    }
}

/// Identifiant annoncé par cette app, si elle partage.
pub async fn own_id(relay: &SharedRelay) -> Option<String> {
    relay.lock().await.running.as_ref().map(|r| r.id.clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    async fn get(port: u16, code: &str) -> u16 {
        let mut s = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        let req = format!("GET /api/v1/info HTTP/1.1\r\nHost: x\r\nx-code: {code}\r\nConnection: close\r\n\r\n");
        s.write_all(req.as_bytes()).await.unwrap();
        let mut out = String::new();
        s.read_to_string(&mut out).await.unwrap();
        out.split(' ').nth(1).unwrap().parse().unwrap()
    }

    #[tokio::test]
    async fn restarts_on_same_port_and_blocks_guessing() {
        let relay = SharedRelay::default();
        let latest = LatestFrame::default();
        let port = 18420;
        for i in 0..5 {
            let code = format!("00000{i}");
            let info = start(&relay, &latest, port, code.clone(), "abcdef0123456789".into()).await.expect("redémarrage sur le même port");
            assert!(info.discoverable, "le port de recherche doit être libéré à chaque arrêt");
            assert_eq!(get(port, &code).await, 200);
        }
        // Lecture depuis un autre PC (lan.rs), avec le bon code puis un mauvais.
        let address = format!("127.0.0.1:{port}");
        let frame = lan::get(&address, "frame", "000004").await.unwrap();
        assert_eq!((frame.status, frame.body.as_str()), (200, "null"));
        assert_eq!(lan::get(&address, "frame", "123456").await.unwrap().status, 401);
        for _ in 1..MAX_FAILS {
            assert_eq!(get(port, "999999").await, 401);
        }
        assert_eq!(get(port, "999999").await, 429);
        assert_eq!(get(port, "000004").await, 429); // bloqué même avec le bon code
        stop(&relay).await;
    }
}
