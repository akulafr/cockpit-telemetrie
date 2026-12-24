// Recherche automatique du PC de jeu sur le réseau local, et lecture de son partage depuis un autre PC.
//
// Ajout à l'app. Le PC qui partage écoute une question sur le port UDP DISCOVERY_PORT et y répond par son nom et le
// port de son partage. Rien n'est annoncé tant que le partage est désactivé, et la réponse ne contient ni données de
// télémétrie ni code d'accès : ce code reste exigé par le relais (relay.rs).
//
// Les requêtes vers l'autre PC passent par ce module et non par la page : la page de l'app n'a pas le droit de lire
// une autre adresse. Il ne sait demander que les deux routes de lecture du relais.

use std::collections::BTreeSet;
use std::net::{IpAddr, Ipv4Addr, SocketAddr, SocketAddrV4};
use std::sync::OnceLock;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio::net::UdpSocket;
use tokio::time::{sleep, timeout_at, Instant};

use crate::lang::tr;

/// Port UDP des questions. Fixe, car l'autre PC doit le connaître d'avance ; indépendant du port du partage.
pub const DISCOVERY_PORT: u16 = 8420;
/// Le chiffre final est la version du protocole.
const QUESTION: &[u8] = b"cockpit-telemetrie:recherche:1";
const SCAN: Duration = Duration::from_millis(1200);
/// Un paquet UDP peut se perdre (Wi-Fi surtout) : la question est posée deux fois.
const REPEAT: Duration = Duration::from_millis(350);
const MAX_BODY: usize = 1024 * 1024;

/// Réponse envoyée sur le réseau.
#[derive(Serialize, Deserialize)]
struct Answer {
    cockpit: u32,
    id: String,
    name: String,
    port: u16,
}

/// Un PC trouvé, tel que l'interface le reçoit.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Peer {
    pub id: String,
    pub name: String,
    pub address: String,
}

/// Adresses d'un réseau domestique : le reste d'Internet n'obtient aucune réponse et n'est jamais interrogé.
fn is_local(ip: IpAddr) -> bool {
    matches!(ip, IpAddr::V4(v4) if v4.is_private() || v4.is_link_local() || v4.is_loopback())
}

pub fn computer_name() -> String {
    ["COMPUTERNAME", "HOSTNAME"].iter().find_map(|k| std::env::var(k).ok()).filter(|n| !n.is_empty()).unwrap_or_else(|| "PC".into())
}

/// Répond aux recherches, sans fin : la tâche s'arrête quand on abandonne ce futur.
pub async fn answer(socket: UdpSocket, id: String, name: String, port: u16) {
    let reply = serde_json::to_vec(&Answer { cockpit: 1, id, name, port }).unwrap_or_default();
    let mut buf = [0u8; 128];
    loop {
        match socket.recv_from(&mut buf).await {
            Ok((n, from)) if &buf[..n] == QUESTION && is_local(from.ip()) => {
                let _ = socket.send_to(&reply, from).await;
            }
            Ok(_) => {}
            // Windows signale ici un correspondant déjà parti, ou un paquet trop long : ce n'est pas une panne.
            Err(_) => sleep(Duration::from_millis(50)).await,
        }
    }
}

/// Lit une réponse. Elle vient du réseau : tout ce qui sort du format attendu est ignoré.
fn parse_answer(data: &[u8], from: SocketAddr) -> Option<Peer> {
    let a: Answer = serde_json::from_slice(data).ok()?;
    let id_ok = (8..=64).contains(&a.id.len()) && a.id.bytes().all(|b| b.is_ascii_alphanumeric());
    if a.cockpit != 1 || a.port == 0 || !id_ok || !is_local(from.ip()) {
        return None;
    }
    let name: String = a.name.chars().filter(|c| !c.is_control()).take(40).collect();
    let name = if name.trim().is_empty() { "PC".into() } else { name };
    Some(Peer { id: a.id, name, address: SocketAddr::new(from.ip(), a.port).to_string() })
}

/// Pose la question depuis une carte réseau et rassemble les réponses.
async fn ask(local: Ipv4Addr, targets: Vec<SocketAddrV4>) -> Vec<Peer> {
    let mut found = Vec::new();
    let Ok(socket) = UdpSocket::bind((local, 0)).await else { return found };
    let _ = socket.set_broadcast(true);
    let start = Instant::now();
    let mut buf = [0u8; 512];
    for until in [start + REPEAT, start + SCAN] {
        for t in &targets {
            let _ = socket.send_to(QUESTION, t).await;
        }
        while let Ok(res) = timeout_at(until, socket.recv_from(&mut buf)).await {
            match res {
                Ok((n, from)) => found.extend(parse_answer(&buf[..n], from)),
                Err(_) => sleep(Duration::from_millis(20)).await,
            }
        }
    }
    found
}

/// Cherche les PC qui partagent, sur toutes les cartes réseau à la fois. `own` : identifiant de cette app, à ignorer.
pub async fn find(own: Option<String>) -> Vec<Peer> {
    let mut nets = BTreeSet::new();
    for i in if_addrs::get_if_addrs().unwrap_or_default() {
        if let if_addrs::IfAddr::V4(v4) = i.addr {
            if is_local(IpAddr::V4(v4.ip)) && !v4.ip.is_loopback() {
                nets.insert((v4.ip, v4.broadcast));
            }
        }
    }
    let tasks: Vec<_> = nets
        .into_iter()
        .map(|(ip, broadcast)| {
            let targets = [Some(Ipv4Addr::BROADCAST), broadcast].into_iter().flatten().map(|b| SocketAddrV4::new(b, DISCOVERY_PORT));
            tokio::spawn(ask(ip, targets.collect()))
        })
        .collect();
    let mut all = Vec::new();
    for t in tasks {
        all.extend(t.await.unwrap_or_default());
    }
    distinct(all, own.as_deref())
}

/// Un PC répond plusieurs fois (question répétée, plusieurs cartes réseau) : on garde sa première adresse.
fn distinct(all: Vec<Peer>, own: Option<&str>) -> Vec<Peer> {
    let mut out: Vec<Peer> = Vec::new();
    for p in all {
        if Some(p.id.as_str()) != own && !out.iter().any(|o| o.id == p.id) {
            out.push(p);
        }
    }
    out.sort_by(|a, b| (&a.name, &a.id).cmp(&(&b.name, &b.id)));
    out
}

#[derive(Serialize)]
pub struct LanResponse {
    pub status: u16,
    pub body: String,
}

fn client() -> Result<&'static reqwest::Client, String> {
    static CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .no_proxy()
                .redirect(reqwest::redirect::Policy::none())
                .connect_timeout(Duration::from_secs(2))
                .timeout(Duration::from_secs(4))
                .build()
                .map_err(|e| e.to_string())
        })
        .as_ref()
        .map_err(Clone::clone)
}

/// Lit une route du relais d'un autre PC. `route` : "info" ou "frame", rien d'autre.
pub async fn get(address: &str, route: &str, code: &str) -> Result<LanResponse, String> {
    let addr: SocketAddr = address
        .parse()
        .ok()
        .filter(|a: &SocketAddr| is_local(a.ip()))
        .ok_or_else(|| tr("Adresse du réseau local attendue, par exemple 192.168.1.20:8420.", "A local network address is expected, for example 192.168.1.20:8420."))?;
    if !matches!(route, "info" | "frame") {
        return Err("route".into());
    }
    let mut res = client()?
        .get(format!("http://{addr}/api/v1/{route}"))
        .header("x-code", code)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let mut body = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
        body.extend_from_slice(&chunk);
        if body.len() > MAX_BODY {
            return Err(tr("réponse trop grosse", "response too large").into());
        }
    }
    Ok(LanResponse { status, body: String::from_utf8_lossy(&body).into_owned() })
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "abcdef0123456789";

    #[tokio::test]
    async fn finds_a_sharing_pc_and_nothing_once_stopped() {
        let socket = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        let SocketAddr::V4(target) = socket.local_addr().unwrap() else { unreachable!() };
        let task = tokio::spawn(answer(socket, ID.into(), "PC-JEU".into(), 8421));

        // Une question inconnue ne reçoit rien et n'arrête pas l'écoute, même trop longue.
        let other = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        other.send_to(b"bonjour", target).await.unwrap();
        other.send_to(&[b'x'; 900], target).await.unwrap();

        let found = distinct(ask(Ipv4Addr::LOCALHOST, vec![target]).await, None);
        assert_eq!(found, [Peer { id: ID.into(), name: "PC-JEU".into(), address: "127.0.0.1:8421".into() }]);
        assert!(distinct(found, Some(ID)).is_empty()); // sa propre app
        let mut buf = [0u8; 64];
        assert!(other.try_recv_from(&mut buf).is_err());

        task.abort();
        let _ = task.await;
        assert!(ask(Ipv4Addr::LOCALHOST, vec![target]).await.is_empty());
    }

    #[test]
    fn ignores_bad_answers() {
        let lan = "192.168.1.20:8420".parse().unwrap();
        let json = |id: &str, port: u32| format!(r#"{{"cockpit":1,"id":"{id}","name":"A\nB","port":{port}}}"#);
        assert_eq!(parse_answer(json(ID, 9000).as_bytes(), lan).unwrap(), Peer { id: ID.into(), name: "AB".into(), address: "192.168.1.20:9000".into() });
        assert!(parse_answer(json(ID, 9000).as_bytes(), "8.8.8.8:8420".parse().unwrap()).is_none());
        assert!(parse_answer(json("<b>12345678", 9000).as_bytes(), lan).is_none());
        assert!(parse_answer(json(ID, 70000).as_bytes(), lan).is_none());
        assert!(parse_answer(b"pas du json", lan).is_none());
    }

    #[tokio::test]
    async fn reads_only_the_local_network_and_known_routes() {
        assert!(get("8.8.8.8:80", "info", "000000").await.is_err());
        assert!(get("exemple.fr:80", "info", "000000").await.is_err());
        assert!(get("127.0.0.1:9", "action", "000000").await.is_err());
    }
}
