// Game.log : ce que l'API ne donne pas (destination choisie sur la carte du jeu, blueprints reçus).
//
// Ajout à l'app, isolé pour pouvoir être retiré : ce fichier, app/src/gamelog.ts et leurs appels.
// Règles : le fichier est ouvert en lecture seule, rien n'est copié ni envoyé. Il contient aussi des données
// personnelles (compte, pseudos d'autres joueurs) : la page ne reçoit que les noms de lieux et de blueprints.

use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;

/// Lu au plus par appel : un fichier de 100 Mo est rattrapé en quelques secondes, sans bloquer.
const CHUNK: u64 = 16 * 1024 * 1024;
/// Début du fichier, qui contient l'heure de lancement du jeu : il change à chaque nouvelle partie.
const HEAD: usize = 200;
const DETECT_EVERY: Duration = Duration::from_secs(60);
const MAX_NAME: usize = 120;
const MAX_BLUEPRINTS: usize = 400;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Place {
    /// Heure du choix, comme dans le fichier (UTC).
    pub at: String,
    /// Code d'une planète ou d'une lune (« nyx1 », « stanton1a ») : la page connaît leurs noms.
    pub body: Option<String>,
    /// Nom d'un lieu au sol, tel que le jeu l'écrit.
    pub name: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Blueprint {
    pub at: String,
    pub name: String,
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Reading {
    /// Destination choisie sur la carte du jeu, seulement si le fichier donne son nom.
    pub chosen: Option<Place>,
    pub blueprints: Vec<Blueprint>,
}

#[derive(Clone)]
enum Named {
    Body(String),
    Site(String),
}

/// Ce que les lignes déjà lues ont appris.
#[derive(Default)]
struct Facts {
    names: HashMap<u64, Named>,
    /// Heure du choix et numéro du lieu.
    target: Option<(String, u64)>,
    blueprints: Vec<Blueprint>,
}

fn between<'a>(text: &'a str, start: &str, end: &str) -> Option<&'a str> {
    let from = text.find(start)? + start.len();
    let len = text[from..].find(end)?;
    Some(&text[from..from + len])
}

/// « nyx1 » et « OOC_Stanton_1a_Ariel » deviennent « nyx1 » et « stanton1a ».
fn body_code(internal: &str) -> String {
    let mut parts = internal.strip_prefix("OOC_").unwrap_or(internal).split('_');
    let system = parts.next().unwrap_or_default();
    let number = if internal.starts_with("OOC_") { parts.next().unwrap_or_default() } else { "" };
    format!("{system}{number}").to_ascii_lowercase()
}

impl Facts {
    /// Ligne attendue : `<heure> [Notice] <Étiquette> texte`. Le reste est ignoré.
    fn line(&mut self, line: &str) {
        let Some((at, rest)) = line.strip_prefix('<').and_then(|l| l.split_once("> [")) else { return };
        let Some((_, rest)) = rest.split_once("] <") else { return };
        let Some((tag, text)) = rest.split_once("> ") else { return };
        match tag {
            "Planet Update Branch Inputs" => {
                if let (Some(name), Some(id)) = (between(text, "Planet '", "'"), between(text, "(entity ", ")").and_then(|i| i.parse().ok())) {
                    self.names.insert(id, Named::Body(body_code(name)));
                }
            }
            // Harvestable Slot Host [nom_interne (Drury's Capital)][990781197521] has…
            "InitializeSlotMetadata_Success" => {
                let Some((host, id)) = between(text, "Slot Host [", "] has").and_then(|h| h.split_once("][")) else { return };
                let name = host.find('(').zip(host.rfind(')')).and_then(|(a, b)| host.get(a + 1..b)).map(str::trim);
                if let (Some(name), Ok(id)) = (name.filter(|n| !n.is_empty()), id.parse()) {
                    self.names.insert(id, Named::Site(name.chars().take(MAX_NAME).collect()));
                }
            }
            "Player Selected Quantum Target - Local" => {
                // Un lieu sans numéro (balise de mission) n'a pas de nom lisible : il efface quand même le choix précédent.
                self.target = between(text, "selected point ", " as their destination").and_then(|i| i.parse().ok()).map(|id| (at.to_string(), id));
            }
            // Arrivée, annulation, saut interrompu ou parti vers le sol : le choix ne vaut plus. Ces lignes peuvent venir
            // d'un autre vaisseau ; mieux vaut alors ne rien afficher qu'une destination périmée.
            "Quantum Drive Arrived - Arrived at Final Destination" | "CMapDisplayStarMap::CancelQuantumRoute" | "QT Replica Abort In Flight" | "QT arrive outside zone" => self.target = None,
            _ if tag.starts_with("QT Abort Reason") => self.target = None,
            // Le joueur quitte le siège du pilote.
            "Vehicle Control Flow" if text.contains("ClearDriver: Local client") => self.target = None,
            "SHUDEvent_OnNotification" => {
                // Le nom peut contenir des guillemets : Venture Legs "Rust Society".
                let Some(name) = text.strip_prefix("Added notification \"Received Blueprint: ").and_then(|n| n.split_once(": \" [")).map(|(n, _)| n.trim()) else { return };
                if !name.is_empty() && self.blueprints.len() < MAX_BLUEPRINTS {
                    self.blueprints.push(Blueprint { at: at.to_string(), name: name.chars().take(MAX_NAME).collect() });
                }
            }
            _ => {}
        }
    }

    fn reading(&self) -> Reading {
        let chosen = self.target.as_ref().and_then(|(at, id)| {
            let (body, name) = match self.names.get(id)?.clone() {
                Named::Body(b) => (Some(b), None),
                Named::Site(n) => (None, Some(n)),
            };
            Some(Place { at: at.clone(), body, name })
        });
        Reading { chosen, blueprints: self.blueprints.clone() }
    }
}

/// Suit un Game.log : seules les lignes ajoutées depuis le dernier appel sont lues.
#[derive(Default)]
struct Follower {
    path: PathBuf,
    head: Vec<u8>,
    offset: u64,
    /// Dernière ligne, pas encore terminée.
    partial: Vec<u8>,
    facts: Facts,
}

impl Follower {
    fn read(&mut self, path: &Path) -> std::io::Result<Reading> {
        let mut file = File::open(path)?;
        let len = file.metadata()?.len();
        let mut head = Vec::with_capacity(HEAD);
        file.by_ref().take(HEAD as u64).read_to_end(&mut head)?;
        if self.path != path || len < self.offset || !head.starts_with(&self.head) {
            *self = Follower { path: path.to_path_buf(), ..Default::default() };
        }
        self.head = head;
        file.seek(SeekFrom::Start(self.offset))?;
        let mut data = std::mem::take(&mut self.partial);
        self.offset += file.take(CHUNK).read_to_end(&mut data)? as u64;
        let end = data.iter().rposition(|&b| b == b'\n').map_or(0, |i| i + 1);
        self.partial = data.split_off(end);
        for line in data.split(|&b| b == b'\n') {
            self.facts.line(String::from_utf8_lossy(line).trim_end());
        }
        let mut reading = self.facts.reading();
        if self.offset < len {
            reading.chosen = None; // la suite du fichier peut avoir changé la destination
        }
        Ok(reading)
    }
}

#[derive(Default)]
pub struct GameLog {
    dirs: Vec<PathBuf>,
    detected: Option<Instant>,
    follower: Follower,
}
pub type Shared = Arc<Mutex<GameLog>>;

/// Lit le Game.log du jeu lancé : celui modifié en dernier, entre le dossier choisi par le joueur et ceux trouvés.
pub fn read(shared: &Shared, chosen_dir: &str) -> Reading {
    let mut log = shared.lock().unwrap_or_else(|e| e.into_inner());
    if log.detected.is_none_or(|t| t.elapsed() > DETECT_EVERY) {
        log.dirs = crate::gamecfg::detect().into_iter().map(PathBuf::from).collect();
        log.detected = Some(Instant::now());
    }
    let chosen = Some(PathBuf::from(chosen_dir)).filter(|d| d.is_absolute());
    let latest = log.dirs.iter().chain(chosen.iter()).map(|d| d.join("Game.log")).filter_map(|p| Some((fs::metadata(&p).ok()?.modified().ok()?, p))).max();
    latest.and_then(|(_, path)| log.follower.read(&path).ok()).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    const PLANETS: &str = "\
<2026-12-25T20:16:00.000Z> [Notice] <Planet Update Branch Inputs> Planet 'nyx1' (entity 990535280745) first update: tech type 0 [Team_PlanetTech][Planet]\r
<2026-12-25T20:16:00.000Z> [Notice] <Planet Update Branch Inputs> Planet 'OOC_Stanton_1a_Ariel' (entity 990535597270) first update: tech type 0 [Team_PlanetTech][Planet]\r
";
    const ARRIVED: &str = "<2026-12-25T20:23:58.216Z> [Notice] <Quantum Drive Arrived - Arrived at Final Destination> [ItemNavigation] | Quantum Drive has arrived at final destination [Team_CGP4][QuantumTravel]\r\n";
    const SITE: &str = "<2026-12-25T20:23:47.928Z> [Notice] <InitializeSlotMetadata_Success> Harvestable Slot Host [location_ht_a_surveyance_l_hub_001 (Drury's Capital)][990781197521] has sucessfully found metadata for [41] slots. [Team_CGP2][Harvestable]\r\n";

    fn select(id: &str) -> String {
        format!("<2026-12-25T20:26:50.284Z> [Notice] <Player Selected Quantum Target - Local> [ItemNavigation][CL][33120] | NOT AUTH | RSI_Galaxy_1[1]|CSCItemNavigation::OnPlayerSelectedQuantumTarget|Player has selected point {id} as their destination, routing locally [Team_CGP4][QuantumTravel]\r\n")
    }
    fn facts(text: &str) -> Facts {
        let mut f = Facts::default();
        text.lines().for_each(|l| f.line(l));
        f
    }
    fn chosen(text: &str) -> Option<(Option<String>, Option<String>)> {
        facts(text).reading().chosen.map(|p| (p.body, p.name))
    }

    #[test]
    fn planets_and_moons_are_named_before_the_jump() {
        assert_eq!(chosen(&format!("{PLANETS}{}", select("990535280745"))), Some((Some("nyx1".into()), None)));
        assert_eq!(chosen(&format!("{PLANETS}{}", select("990535597270"))), Some((Some("stanton1a".into()), None)));
    }

    #[test]
    fn a_ground_site_is_named_only_once_seen() {
        let go = select("990781197521");
        assert_eq!(chosen(&go), None);
        assert_eq!(chosen(&format!("{go}{SITE}{ARRIVED}{go}")), Some((None, Some("Drury's Capital".into()))));
    }

    #[test]
    fn the_choice_ends_when_it_no_longer_holds() {
        let go = format!("{PLANETS}{}", select("990535280745"));
        for end in [
            ARRIVED,
            "<2026-12-23T14:48:08.026Z> [Notice] <CMapDisplayStarMap::CancelQuantumRoute> We are requesting a cancellation of the quantum route [Team_CGP5][UI]",
            "<2026-12-25T22:58:05.410Z> [Notice] <QT Abort Reason Align No Target> [QuantumDrive][AbortNotice] Align failed, missing calibration target.",
            "<2026-12-25T22:58:28.758Z> [Error] <QT arrive outside zone> Error: Attempting to spline QT to Hub on the surface of nyx1",
            "<2026-12-25T23:00:54.561Z> [Notice] <Vehicle Control Flow> CVehicleMovementBase::ClearDriver: Local client node [1] releasing control token for 'RSI_Galaxy_1' [1]",
            &select("MISSION_QT_Beacon_926200572681"),
            &select("990535327056"),
        ] {
            assert_eq!(chosen(&format!("{go}{end}")), None, "{end}");
        }
    }

    #[test]
    fn a_blueprint_is_noted_once_with_its_whole_name() {
        let f = facts("\
<2026-12-25T23:03:01.129Z> [Notice] <SHUDEvent_OnNotification> Added notification \"Received Blueprint: Venture Legs \"Rust Society\": \" [20] to queue. New queue size: 2, MissionId: [0]
<2026-12-25T23:03:01.129Z>    \"Received Blueprint: Venture Legs \"Rust Society\": \" [20]
<2026-12-25T23:03:06.052Z> [Notice] <UpdateNotificationItem> Notification \"Received Blueprint: Venture Legs \"Rust Society\": \" [20], Action: Next [Missions]
<2026-12-25T23:04:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"Contract Accepted:  Return Stolen Goods <EM4>[BP]</EM4>: \" [21] to queue.");
        assert_eq!(f.blueprints, [Blueprint { at: "2026-12-25T23:03:01.129Z".into(), name: "Venture Legs \"Rust Society\"".into() }]);
    }

    #[test]
    fn follows_the_file_and_starts_over_with_a_new_game() {
        let dir = std::env::temp_dir().join(format!("starpit-gamelog-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("Game.log");
        let go = select("990535280745");
        let (first, second) = go.split_at(90);
        fs::write(&path, format!("<2026-12-25T19:44:44.099Z> Log started\r\n{PLANETS}{first}")).unwrap();
        let mut f = Follower::default();
        assert_eq!(f.read(&path).unwrap().chosen, None);
        // La fin de la ligne arrive à l'appel suivant.
        fs::OpenOptions::new().append(true).open(&path).unwrap().write_all(second.as_bytes()).unwrap();
        assert_eq!(f.read(&path).unwrap().chosen.unwrap().body.as_deref(), Some("nyx1"));
        assert_eq!(f.read(&path).unwrap().chosen.unwrap().body.as_deref(), Some("nyx1"));
        // Nouvelle partie, fichier déjà plus long que l'ancien.
        fs::write(&path, format!("<2026-12-25T22:15:11.399Z> Log started\r\n{go}{}", " \r\n".repeat(2000))).unwrap();
        assert_eq!(f.read(&path).unwrap(), Reading::default());
        fs::remove_dir_all(&dir).unwrap();
    }
}
