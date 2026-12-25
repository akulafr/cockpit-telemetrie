// Configuration du jeu : repère le dossier d'installation de Star Citizen et édite son user.cfg
// (variables de télémétrie documentées dans le SDK, docs/telemetry-service.md).
//
// Ajout à l'app. Règles : on ne touche qu'aux clés demandées, toutes les autres lignes restent
// identiques ; l'original est copié dans user.cfg.bak à la première écriture, puis jamais écrasé ; l'écriture passe par un
// fichier temporaire puis un renommage, pour ne jamais laisser un user.cfg à moitié écrit.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::lang::tr;

/// Clés que l'app sait lire et écrire. Pas la phrase de passe : le joueur la copie depuis le jeu, et sa ligne reste intacte.
pub const KEYS: &[&str] = &[
    "server.game.telemetry.enabled",
    "server.game.telemetry.debug.displayinfo",
    "server.game.telemetry.trigger.actions.enabled",
];

#[derive(Serialize)]
pub struct CfgState {
    pub dir: String,
    pub cfg_path: String,
    /// Le dossier contient Data.p4k : c'est bien un dossier de jeu (LIVE, PTU…).
    pub looks_like_game: bool,
    pub cfg_exists: bool,
    /// Valeurs actuelles des clés connues (absentes = non définies dans user.cfg).
    pub values: BTreeMap<String, String>,
}

#[derive(Deserialize)]
pub struct CfgChange {
    pub key: String,
    /// Some(valeur) = définir ; None = retirer la ligne.
    pub value: Option<String>,
}

fn cfg_path(dir: &Path) -> PathBuf {
    dir.join("user.cfg")
}

/// Découpe une ligne "clé = valeur" ou "clé valeur". Ignore commentaires et lignes vides.
fn parse_line(line: &str) -> Option<(String, String)> {
    let t = line.trim();
    if t.is_empty() || t.starts_with(';') || t.starts_with("--") || t.starts_with("//") || t.starts_with('#') {
        return None;
    }
    let (k, v) = match t.find('=') {
        Some(i) => (&t[..i], &t[i + 1..]),
        None => match t.find(char::is_whitespace) {
            Some(i) => (&t[..i], &t[i..]),
            None => (t, ""),
        },
    };
    let k = k.trim();
    if k.is_empty() || k.contains(char::is_whitespace) {
        return None;
    }
    Some((k.to_ascii_lowercase(), v.trim().to_string()))
}

/// Lit le fichier octet par octet (Latin-1) : un user.cfg qui n'est pas en UTF-8 reste intact à la réécriture.
fn read_text(path: &Path) -> std::io::Result<String> {
    let bytes = fs::read(path)?;
    Ok(bytes.strip_prefix(BOM).unwrap_or(&bytes).iter().map(|&b| b as char).collect())
}
const BOM: &[u8] = &[0xEF, 0xBB, 0xBF];

/// Inverse de read_text : chaque caractère redevient son octet d'origine.
fn to_bytes(text: &str) -> Vec<u8> {
    text.chars().map(|c| c as u32 as u8).collect()
}

pub fn read_state(dir: &str) -> CfgState {
    let d = PathBuf::from(dir);
    let p = cfg_path(&d);
    let mut values = BTreeMap::new();
    let cfg_exists = p.is_file();
    if let Ok(text) = read_text(&p) {
        for line in text.lines() {
            if let Some((k, v)) = parse_line(line) {
                if KEYS.contains(&k.as_str()) {
                    values.insert(k, v); // la dernière occurrence l'emporte, comme dans le jeu
                }
            }
        }
    }
    CfgState {
        dir: dir.to_string(),
        cfg_path: p.to_string_lossy().into_owned(),
        looks_like_game: d.join("Data.p4k").is_file(),
        cfg_exists,
        values,
    }
}

/// Applique les changements au texte de user.cfg et renvoie le nouveau texte.
pub fn apply_to_text(text: &str, changes: &[CfgChange]) -> String {
    let nl = if text.contains("\r\n") || text.is_empty() { "\r\n" } else { "\n" };
    let mut lines: Vec<String> = text.lines().map(str::to_owned).collect();
    for ch in changes {
        let key = ch.key.to_ascii_lowercase();
        // On retire toutes les occurrences existantes de la clé…
        let first = lines.iter().position(|l| parse_line(l).is_some_and(|(k, _)| k == key));
        lines.retain(|l| !parse_line(l).is_some_and(|(k, _)| k == key));
        // …puis on remet la nouvelle valeur à la place de la première, ou à la fin.
        if let Some(v) = &ch.value {
            let new_line = format!("{} = {}", ch.key, v);
            match first {
                Some(i) if i <= lines.len() => lines.insert(i, new_line),
                _ => lines.push(new_line),
            }
        }
    }
    let mut out = lines.join(nl);
    out.push_str(nl);
    out
}

fn validate(changes: &[CfgChange]) -> Result<(), String> {
    for ch in changes {
        if !KEYS.contains(&ch.key.to_ascii_lowercase().as_str()) {
            return Err(tr(format!("Clé non prise en charge : {}", ch.key), format!("Unsupported key: {}", ch.key)));
        }
        if let Some(v) = &ch.value {
            let ok = !v.is_empty() && v.len() <= 128 && v.trim() == v && v.chars().all(|c| c == ' ' || c.is_ascii_graphic());
            if !ok {
                return Err(tr(
                    format!("Valeur invalide pour {} (1 à 128 caractères ASCII, sans espace au début ni à la fin).", ch.key),
                    format!("Invalid value for {} (1 to 128 ASCII characters, no space at the start or end).", ch.key),
                ));
            }
        }
    }
    Ok(())
}

pub fn write(dir: &str, changes: &[CfgChange]) -> Result<CfgState, String> {
    validate(changes)?;
    let d = PathBuf::from(dir);
    if !d.is_dir() {
        return Err(tr("Ce dossier n'existe pas.", "This folder does not exist.").into());
    }
    let p = cfg_path(&d);
    let old = if p.is_file() { read_text(&p).map_err(|e| tr(format!("Lecture de user.cfg impossible : {e}"), format!("Cannot read user.cfg: {e}")))? } else { String::new() };
    let new = apply_to_text(&old, changes);
    let denied = |e: std::io::Error| {
        if e.kind() == std::io::ErrorKind::PermissionDenied {
            tr(
                "Windows refuse l'écriture dans ce dossier (droits insuffisants). Ferme l'app, fais un clic droit \
                 sur l'exe > « Exécuter en tant qu'administrateur », applique, puis relance-la normalement.",
                "Windows refuses to write to this folder (insufficient rights). Close the app, right-click \
                 the exe > \"Run as administrator\", apply, then start it again normally.",
            )
            .to_string()
        } else {
            tr(format!("Écriture impossible : {e}"), format!("Cannot write: {e}"))
        }
    };
    // La première sauvegarde est l'original : on ne l'écrase jamais.
    let bak = d.join("user.cfg.bak");
    if p.is_file() && !bak.exists() {
        fs::copy(&p, &bak).map_err(denied)?;
    }
    let tmp = d.join("user.cfg.cockpit-tmp");
    fs::write(&tmp, to_bytes(&new)).map_err(denied)?;
    fs::rename(&tmp, &p).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        denied(e)
    })?;
    Ok(read_state(dir))
}

/// Dossiers de jeu probables (contenant Data.p4k), sur tous les lecteurs.
pub fn detect() -> Vec<String> {
    #[cfg_attr(not(windows), allow(unused_mut))]
    let mut found = Vec::new();
    #[cfg(windows)]
    {
        let roots = [
            r"Program Files\Roberts Space Industries\StarCitizen",
            r"Roberts Space Industries\StarCitizen",
            r"Games\Roberts Space Industries\StarCitizen",
            r"Games\StarCitizen",
            r"StarCitizen",
        ];
        let channels = ["LIVE", "PTU", "EPTU", "HOTFIX", "TECH-PREVIEW"];
        for letter in b'C'..=b'Z' {
            let drive = format!("{}:\\", letter as char);
            if !Path::new(&drive).exists() {
                continue;
            }
            for r in roots {
                for c in channels {
                    let dir = Path::new(&drive).join(r).join(c);
                    if dir.join("Data.p4k").is_file() {
                        let s = dir.to_string_lossy().into_owned();
                        if !found.contains(&s) {
                            found.push(s);
                        }
                    }
                }
            }
        }
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ch(k: &str, v: Option<&str>) -> CfgChange {
        CfgChange { key: k.into(), value: v.map(str::to_owned) }
    }

    #[test]
    fn keeps_other_lines_and_updates_in_place() {
        let src = "r_displayinfo = 0\r\n; commentaire\r\nserver.game.telemetry.enabled = 0\r\ng_language = french_(france)\r\n";
        let out = apply_to_text(src, &[ch("server.game.telemetry.enabled", Some("1"))]);
        assert_eq!(out, "r_displayinfo = 0\r\n; commentaire\r\nserver.game.telemetry.enabled = 1\r\ng_language = french_(france)\r\n");
    }

    #[test]
    fn appends_missing_and_removes_duplicates() {
        let src = "Server.Game.Telemetry.Enabled 0\nfoo = 1\nserver.game.telemetry.enabled=0\n";
        let out = apply_to_text(src, &[
            ch("server.game.telemetry.enabled", Some("1")),
            ch("server.game.telemetry.debug.displayinfo", Some("1")),
        ]);
        assert_eq!(out, "server.game.telemetry.enabled = 1\nfoo = 1\nserver.game.telemetry.debug.displayinfo = 1\n");
    }

    #[test]
    fn removes_key() {
        let out = apply_to_text("a = 1\r\nserver.game.telemetry.debug.displayinfo = 1\r\n", &[ch("server.game.telemetry.debug.displayinfo", None)]);
        assert_eq!(out, "a = 1\r\n");
    }

    #[test]
    fn existing_passphrase_is_kept_and_never_reported() {
        let dir = std::env::temp_dir().join(format!("cockpit-cfg-test3-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("user.cfg"), "server.game.telemetry.passphrase = secret\r\n").unwrap();
        let st = write(dir.to_str().unwrap(), &[ch("server.game.telemetry.enabled", Some("1"))]).unwrap();
        assert_eq!(fs::read_to_string(dir.join("user.cfg")).unwrap(), "server.game.telemetry.passphrase = secret\r\nserver.game.telemetry.enabled = 1\r\n");
        assert!(!st.values.values().any(|v| v == "secret"));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn empty_file_gets_crlf() {
        assert_eq!(apply_to_text("", &[ch("server.game.telemetry.enabled", Some("1"))]), "server.game.telemetry.enabled = 1\r\n");
    }

    #[test]
    fn rejects_unknown_key_and_bad_values() {
        assert!(validate(&[ch("r_displayinfo", Some("1"))]).is_err());
        assert!(validate(&[ch("server.game.telemetry.enabled", Some(" 1"))]).is_err());
        assert!(validate(&[ch("server.game.telemetry.enabled", Some("1"))]).is_ok());
        assert!(validate(&[ch("server.game.telemetry.passphrase", Some("abc"))]).is_err());
    }

    #[test]
    fn write_roundtrip_with_backup() {
        let dir = std::env::temp_dir().join(format!("cockpit-cfg-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("user.cfg"), "\u{feff}g_language = english\r\n").unwrap();
        let st = write(dir.to_str().unwrap(), &[ch("server.game.telemetry.enabled", Some("1"))]).unwrap();
        assert_eq!(st.values.get("server.game.telemetry.enabled").map(String::as_str), Some("1"));
        assert_eq!(fs::read_to_string(dir.join("user.cfg")).unwrap(), "g_language = english\r\nserver.game.telemetry.enabled = 1\r\n");
        assert!(dir.join("user.cfg.bak").is_file());
        assert!(!dir.join("user.cfg.cockpit-tmp").exists());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn keeps_non_utf8_bytes_and_first_backup() {
        let dir = std::env::temp_dir().join(format!("cockpit-cfg-test2-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let original = b"; r\xe9glages\r\nfoo = 1\r\n";
        fs::write(dir.join("user.cfg"), original).unwrap();
        let d = dir.to_str().unwrap();
        write(d, &[ch("server.game.telemetry.enabled", Some("1"))]).unwrap();
        write(d, &[ch("server.game.telemetry.enabled", Some("0"))]).unwrap();
        assert!(fs::read(dir.join("user.cfg")).unwrap().starts_with(original));
        assert_eq!(fs::read(dir.join("user.cfg.bak")).unwrap(), original);
        fs::remove_dir_all(&dir).unwrap();
    }
}
