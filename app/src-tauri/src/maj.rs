// Mise à jour automatique depuis les Releases GitHub du projet.
//
// Ajout à l'app. L'exe est portable (pas d'installateur), donc l'updater officiel de Tauri ne convient pas :
// il ne sait remplacer que des installations NSIS ou MSI. Ici, on télécharge STARPIT-telemetrie-vX.Y.Z.zip, on vérifie
// son empreinte SHA-256 (celle que GitHub publie avec le fichier), puis on échange l'exe sur place. Windows refuse
// d'écraser un exe en cours d'exécution mais accepte de le renommer : l'ancien devient « .ancien » et il est
// supprimé au lancement suivant. Les textes de licence du zip sont copiés avec l'exe, dans le dossier licences.
//
// Dossier protégé (Program Files, par exemple) : l'app reste sans droits particuliers. Au clic du joueur, elle lance son
// propre exe avec INSTALLER_ARG et le verbe « runas » : Windows affiche sa demande d'autorisation, cette copie remplace les
// fichiers puis se ferme aussitôt, sans ouvrir de fenêtre.
//
// Limite connue : l'empreinte prouve que le fichier est bien celui de la Release, pas qui a publié la Release.

use std::ffi::OsString;
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use semver::Version;
use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::lang::tr;

/// Adresse remplaçable à la compilation seulement, pour l'essai de bout en bout (app/essai-maj.mjs).
const LATEST: &str = match option_env!("COCKPIT_MAJ_API") {
    Some(url) => url,
    None => "https://api.github.com/repos/akulafr/cockpit-telemetrie/releases/latest",
};
const MAX_SIZE: u64 = 200 * 1024 * 1024;

/// Nom commun du zip de la Release et de l'exe qu'il contient, sans extension.
/// Le workflow construire-windows.yml les fabrique sous ce nom, et les apps installées les cherchent ainsi : ne pas le changer.
fn package_name(version: &str) -> String {
    format!("STARPIT-telemetrie-v{version}")
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
    digest: Option<String>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Update {
    pub version: String,
    url: String,
    sha256: String,
}

/// Mise à jour trouvée par la dernière vérification, en attente d'installation.
#[derive(Default)]
pub struct Pending(pub Mutex<Option<Update>>);

/// Exe mis en place par maj_install, s'il a changé de nom : c'est lui qu'il faut relancer.
#[derive(Default)]
pub struct Renamed(pub Mutex<Option<PathBuf>>);

/// Mise à jour téléchargée que Windows a refusé d'écrire dans le dossier de l'app, en attente de l'autorisation du joueur.
#[derive(Default)]
pub struct Blocked(pub Mutex<Option<(Update, Vec<u8>)>>);

/// Échec de l'installation. `denied` : Windows a refusé l'accès au dossier, une autorisation peut suffire.
#[derive(Debug)]
pub struct Failure {
    pub message: String,
    pub denied: bool,
}

impl From<String> for Failure {
    fn from(message: String) -> Self {
        Failure { message, denied: false }
    }
}

impl From<&str> for Failure {
    fn from(message: &str) -> Self {
        message.to_owned().into()
    }
}

/// Mise à jour à installer, si la Release est plus récente et complète.
/// Une Release sans zip est ignorée : le zip n'arrive qu'à la fin de la compilation.
fn select(release: Release, current: &Version) -> Option<Update> {
    let version = Version::parse(release.tag_name.trim_start_matches('v')).ok()?;
    if version <= *current {
        return None;
    }
    let zip_name = format!("{}.zip", package_name(&version.to_string()));
    let asset = release.assets.into_iter().find(|a| a.name == zip_name)?;
    let sha256 = asset.digest?.strip_prefix("sha256:")?.to_ascii_lowercase();
    Some(Update { version: version.to_string(), url: asset.browser_download_url, sha256 })
}

fn client(timeout: Duration) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("cockpit-telemetrie")
        .connect_timeout(Duration::from_secs(5))
        .timeout(timeout)
        .build()
        .map_err(|e| e.to_string())
}

pub async fn check(current: &Version) -> Result<Option<Update>, String> {
    let body = client(Duration::from_secs(10))?
        .get(LATEST)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| e.to_string())?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;
    let release: Release = serde_json::from_slice(&body).map_err(|e| e.to_string())?;
    Ok(select(release, current))
}

pub async fn download(update: &Update) -> Result<Vec<u8>, String> {
    let fail = |e: reqwest::Error| tr(format!("téléchargement interrompu ({e})"), format!("download interrupted ({e})"));
    let mut res = client(Duration::from_secs(600))?
        .get(&update.url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(fail)?;
    let mut data = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(fail)? {
        data.extend_from_slice(&chunk);
        if data.len() as u64 > MAX_SIZE {
            return Err(tr("fichier trop gros", "file too large").into());
        }
    }
    if checksum(&data) != update.sha256 {
        return Err(tr("fichier abîmé (empreinte différente de celle de GitHub)", "damaged file (its checksum differs from the one on GitHub)").into());
    }
    Ok(data)
}

fn checksum(data: &[u8]) -> String {
    Sha256::digest(data).iter().map(|b| format!("{b:02x}")).collect()
}

fn with_suffix(exe: &Path, suffix: &str) -> PathBuf {
    let mut name: OsString = exe.as_os_str().to_owned();
    name.push(suffix);
    PathBuf::from(name)
}

/// Emplacement de l'exe après la mise à jour. Un exe téléchargé s'appelle « …-v0.4.0.exe » : ce numéro suit la version.
/// Un nom sans numéro ne change pas, ce qui garde les raccourcis et l'autorisation du pare-feu.
fn updated_path(exe: &Path, current: &Version, new: &str) -> PathBuf {
    let name = exe.file_name().and_then(|n| n.to_str()).unwrap_or_default();
    let target = exe.with_file_name(name.replacen(&format!("-v{current}"), &format!("-v{new}"), 1));
    // Un autre fichier porte déjà ce nom : on ne l'écrase pas.
    if target == exe || target.exists() { exe.to_owned() } else { target }
}

/// Remplace `exe` par celui du zip et met à jour les licences à côté. En cas d'échec, l'exe actuel reste en place.
/// Renvoie l'emplacement du nouvel exe.
pub fn install(zip_data: &[u8], exe: &Path, current: &Version, new: &str) -> Result<PathBuf, Failure> {
    let unreadable = |e: &dyn std::fmt::Display| tr(format!("zip illisible ({e})"), format!("unreadable zip ({e})"));
    let dir = exe.parent().ok_or_else(|| tr("dossier de l'app introuvable", "app folder not found"))?;
    let mut zip = zip::ZipArchive::new(Cursor::new(zip_data)).map_err(|e| unreadable(&e))?;

    let exe_name = format!("{}.exe", package_name(new));

    // Tout est lu en mémoire avant de toucher au disque.
    let mut new_exe = None;
    let mut licences = Vec::new();
    for i in 0..zip.len() {
        let file = zip.by_index(i).map_err(|e| unreadable(&e))?;
        if file.is_dir() {
            continue;
        }
        let name = file.name().replace('\\', "/");
        let mut data = Vec::new();
        file.take(MAX_SIZE).read_to_end(&mut data).map_err(|e| unreadable(&e))?;
        if name == exe_name {
            new_exe = Some(data);
        } else if let Some(n) = name.strip_prefix("licences/") {
            // Fichiers directs du dossier seulement : aucun nom ne peut sortir de licences/.
            if !n.contains(['/', ':']) && n != ".." {
                licences.push((n.to_owned(), data));
            }
        }
    }
    let new_exe = new_exe.filter(|d| d.starts_with(b"MZ")).ok_or_else(|| tr("le zip ne contient pas l'app", "the zip does not contain the app"))?;
    if licences.is_empty() {
        return Err(tr("le zip ne contient pas les licences", "the zip does not contain the licenses").into());
    }

    let refused = |e: std::io::Error| {
        let d = dir.display();
        Failure {
            message: tr(format!("écriture refusée dans {d} ({e})"), format!("cannot write to {d} ({e})")),
            denied: e.kind() == std::io::ErrorKind::PermissionDenied,
        }
    };
    let lic_dir = dir.join("licences");
    fs::create_dir_all(&lic_dir).map_err(refused)?;
    for (name, data) in licences {
        fs::write(lic_dir.join(name), data).map_err(refused)?;
    }

    let target = updated_path(exe, current, new);
    let fresh = with_suffix(&target, ".nouveau");
    let old = with_suffix(&target, ".ancien"); // d'après le nouveau nom : c'est le nouvel exe qui le supprimera
    let swap = fs::write(&fresh, new_exe).and_then(|()| fs::rename(exe, &old)).and_then(|()| {
        fs::rename(&fresh, &target).inspect_err(|_| {
            let _ = fs::rename(&old, exe);
        })
    });
    swap.map_err(|e| {
        let _ = fs::remove_file(&fresh);
        refused(e)
    })?;
    Ok(target)
}

/// Premier argument de la copie lancée avec autorisation. Suivent : le zip, son empreinte, la version actuelle, la nouvelle.
const INSTALLER_ARG: &str = "--maj-installer";
const EXIT_FAILED: i32 = 1;
const EXIT_DENIED: i32 = 5;

/// Copie lancée avec autorisation : installe la mise à jour à côté de cet exe et renvoie le code de sortie.
/// Renvoie None au lancement normal de l'app.
pub fn run_installer() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    if args.next()? != INSTALLER_ARG {
        return None;
    }
    let args: Vec<OsString> = args.collect();
    let result = std::env::current_exe().map_err(|e| e.to_string().into()).and_then(|exe| install_from_args(&args, &exe));
    Some(match result {
        Ok(()) => 0,
        Err(e) if e.denied => EXIT_DENIED,
        Err(_) => EXIT_FAILED,
    })
}

fn install_from_args(args: &[OsString], exe: &Path) -> Result<(), Failure> {
    let [zip, sha256, current, new] = args else { return Err("arguments".into()) };
    let text = |s: &OsString| s.to_str().map(str::to_owned).ok_or("arguments");
    let version = |s: &OsString| Version::parse(&text(s)?).map_err(|e| e.to_string());
    let (current, new) = (version(current)?, version(new)?);
    let data = fs::read(zip).map_err(|e| e.to_string())?;
    // Le zip attend dans un dossier que tout programme du joueur peut modifier : on revérifie ce qui a été lu.
    if checksum(&data) != text(sha256)? {
        return Err("empreinte".into());
    }
    let target = install(&data, exe, &current, &new.to_string())?;
    // Sans droits, la nouvelle app ne pourra pas supprimer l'ancien exe, encore ouvert ici : Windows le fera au redémarrage du PC.
    #[cfg(windows)]
    unsafe {
        use windows::core::HSTRING;
        use windows::Win32::Storage::FileSystem::{MoveFileExW, MOVEFILE_DELAY_UNTIL_REBOOT};
        let _ = MoveFileExW(&HSTRING::from(with_suffix(&target, ".ancien").as_path()), None, MOVEFILE_DELAY_UNTIL_REBOOT);
    }
    #[cfg(not(windows))]
    let _ = target;
    Ok(())
}

/// Demande l'autorisation à Windows, puis installe. `owner` : fenêtre de l'app, pour que la demande s'affiche devant.
/// Renvoie l'emplacement du nouvel exe, ou None si le joueur refuse.
#[cfg(windows)]
pub fn install_with_permission(zip_data: &[u8], update: &Update, exe: &Path, current: &Version, owner: isize) -> Result<Option<PathBuf>, String> {
    let target = updated_path(exe, current, &update.version);
    let zip = std::env::temp_dir().join(format!("starpit-maj-{}.zip", std::process::id()));
    fs::write(&zip, zip_data).map_err(|e| e.to_string())?;
    let args = format!("{INSTALLER_ARG} \"{}\" {} {current} {}", zip.display(), update.sha256, update.version);
    let code = run_as_admin(exe, &args, owner);
    let _ = fs::remove_file(&zip);
    match code? {
        None => Ok(None),
        Some(0) => Ok(Some(target)),
        Some(EXIT_DENIED) => Err(tr(
            "écriture refusée même avec l'autorisation, un antivirus ou la protection contre les ransomwares bloque peut-être ce dossier",
            "writing was refused even with permission, an antivirus or ransomware protection may be blocking this folder",
        ).into()),
        Some(code) => Err(tr(format!("installation interrompue (code {code})"), format!("installation interrupted (code {code})"))),
    }
}

#[cfg(not(windows))]
pub fn install_with_permission(_: &[u8], _: &Update, _: &Path, _: &Version, _: isize) -> Result<Option<PathBuf>, String> {
    Err("Windows".into())
}

/// Lance `exe` avec les droits d'administrateur et attend sa fin. Renvoie son code de sortie, ou None si le joueur refuse.
#[cfg(windows)]
fn run_as_admin(exe: &Path, args: &str, owner: isize) -> Result<Option<i32>, String> {
    use windows::core::{w, HRESULT, HSTRING, PCWSTR};
    use windows::Win32::Foundation::{CloseHandle, ERROR_CANCELLED, HWND};
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
    use windows::Win32::System::Threading::{GetExitCodeProcess, WaitForSingleObject, INFINITE};
    use windows::Win32::UI::Shell::{ShellExecuteExW, SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW};

    let (file, params) = (HSTRING::from(exe), HSTRING::from(args));
    let mut info = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
        hwnd: HWND(owner as *mut _),
        lpVerb: w!("runas"),
        lpFile: PCWSTR(file.as_ptr()),
        lpParameters: PCWSTR(params.as_ptr()),
        ..Default::default()
    };
    unsafe {
        let com = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let launched = ShellExecuteExW(&mut info);
        if com.is_ok() {
            CoUninitialize();
        }
        match launched {
            Err(e) if e.code() == HRESULT::from_win32(ERROR_CANCELLED.0) => return Ok(None),
            other => other.map_err(|e| e.to_string())?,
        }
        let mut code = 0;
        WaitForSingleObject(info.hProcess, INFINITE);
        let read = GetExitCodeProcess(info.hProcess, &mut code);
        let _ = CloseHandle(info.hProcess);
        read.map_err(|e| e.to_string())?;
        Ok(Some(code as i32))
    }
}

/// Supprime l'exe d'avant la mise à jour. Il peut rester verrouillé un instant, le temps que l'ancienne app se ferme.
pub fn cleanup(exe: &Path) {
    let old = with_suffix(exe, ".ancien");
    for _ in 0..20 {
        if !old.exists() || fs::remove_file(&old).is_ok() {
            return;
        }
        std::thread::sleep(Duration::from_millis(500));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn release(tag: &str, asset: &str, digest: Option<&str>) -> Release {
        Release {
            tag_name: tag.into(),
            assets: vec![Asset {
                name: asset.into(),
                browser_download_url: "https://exemple/zip".into(),
                digest: digest.map(Into::into),
            }],
        }
    }

    fn make_zip(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut w = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for (name, data) in files {
            w.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
            w.write_all(data).unwrap();
        }
        w.finish().unwrap().into_inner()
    }

    fn temp_dir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("cockpit-maj-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn only_newer_complete_releases() {
        let cur = Version::new(1, 3, 0);
        let d = Some("sha256:AB");
        let zip = |v: &str| format!("STARPIT-telemetrie-v{v}.zip");
        assert_eq!(select(release("v1.10.0", &zip("1.10.0"), d), &cur).unwrap().sha256, "ab");
        assert!(select(release("v1.3.0", &zip("1.3.0"), d), &cur).is_none());
        assert!(select(release("v1.2.0", &zip("1.2.0"), d), &cur).is_none());
        assert!(select(release("essai", &zip("essai"), d), &cur).is_none());
        // un exe d'essai passe à la version finale, jamais à la précédente
        let test = Version::parse("1.4.0-essai.1").unwrap();
        assert!(select(release("v1.4.0", &zip("1.4.0"), d), &test).is_some());
        assert!(select(release("v1.3.1", &zip("1.3.1"), d), &test).is_none());
        // zip pas encore joint, d'une autre version, ou sans empreinte
        assert!(select(release("v1.4.0", "autre.txt", d), &cur).is_none());
        assert!(select(release("v1.4.0", &zip("1.3.0"), d), &cur).is_none());
        assert!(select(release("v1.4.0", &zip("1.4.0"), None), &cur).is_none());
    }

    #[test]
    fn swaps_exe_and_licences() {
        let dir = temp_dir("ok");
        let exe = dir.join("Mon cockpit.exe"); // l'utilisateur a pu renommer l'exe
        fs::write(&exe, b"MZ ancien").unwrap();
        let zip = make_zip(&[("STARPIT-telemetrie-v1.4.0.exe", b"MZ nouveau"), ("licences/LICENSE.txt", b"L"), ("licences/../pirate.txt", b"X")]);
        assert_eq!(install(&zip, &exe, &Version::new(1, 3, 1), "1.4.0").unwrap(), exe);
        assert_eq!(fs::read(&exe).unwrap(), b"MZ nouveau");
        assert_eq!(fs::read(dir.join("licences/LICENSE.txt")).unwrap(), b"L");
        assert!(!dir.join("pirate.txt").exists());
        cleanup(&exe);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 2); // exe et licences, aucun reste
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn number_in_the_name_follows_the_version() {
        let dir = temp_dir("nom");
        let cur = Version::parse("1.4.0-essai.1").unwrap();
        let exe = dir.join("STARPIT-telemetrie-v1.4.0-essai.1.exe");
        let next = dir.join("STARPIT-telemetrie-v1.4.0.exe");
        fs::write(&exe, b"MZ ancien").unwrap();
        let zip = make_zip(&[("STARPIT-telemetrie-v1.4.0.exe", b"MZ nouveau"), ("licences/LICENSE.txt", b"L")]);
        assert_eq!(install(&zip, &exe, &cur, "1.4.0").unwrap(), next);
        assert_eq!(fs::read(&next).unwrap(), b"MZ nouveau");
        cleanup(&next);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 2);

        // Le nouveau nom est déjà pris (une autre copie de l'app) : elle reste intacte.
        fs::write(&exe, b"MZ ancien").unwrap();
        fs::write(&next, b"MZ autre").unwrap();
        assert_eq!(install(&zip, &exe, &cur, "1.4.0").unwrap(), exe);
        assert_eq!(fs::read(&next).unwrap(), b"MZ autre");
        assert_eq!(fs::read(&exe).unwrap(), b"MZ nouveau");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn installer_checks_the_zip_again() {
        let dir = temp_dir("autorisation");
        let app = dir.join("app");
        fs::create_dir(&app).unwrap();
        let exe = app.join("STARPIT-telemetrie-v1.3.1.exe");
        fs::write(&exe, b"MZ ancien").unwrap();
        let data = make_zip(&[("STARPIT-telemetrie-v1.4.0.exe", b"MZ nouveau"), ("licences/LICENSE.txt", b"L")]);
        let zip = dir.join("maj.zip");
        fs::write(&zip, &data).unwrap();
        let args = |sum: &str| [zip.clone().into_os_string(), sum.into(), "1.3.1".into(), "1.4.0".into()];
        assert!(install_from_args(&args(&"0".repeat(64)), &exe).is_err());
        assert!(install_from_args(&args(&checksum(&data))[..3], &exe).is_err());
        assert_eq!(fs::read_dir(&app).unwrap().count(), 1);
        install_from_args(&args(&checksum(&data)), &exe).unwrap();
        assert_eq!(fs::read(app.join("STARPIT-telemetrie-v1.4.0.exe")).unwrap(), b"MZ nouveau");
        assert!(!exe.exists());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn bad_zip_leaves_exe_untouched() {
        let dir = temp_dir("ko");
        let exe = dir.join("STARPIT.exe");
        fs::write(&exe, b"MZ ancien").unwrap();
        for bad in [
            b"pas un zip".to_vec(),
            make_zip(&[("licences/LICENSE.txt", b"L")]),
            make_zip(&[("STARPIT-telemetrie-v1.4.0.exe", b"<html>"), ("licences/LICENSE.txt", b"L")]),
            make_zip(&[("STARPIT-telemetrie-v1.4.0.exe", b"MZ nouveau")]),
            make_zip(&[("STARPIT-telemetrie-v1.3.0.exe", b"MZ autre version"), ("licences/LICENSE.txt", b"L")]),
        ] {
            assert!(install(&bad, &exe, &Version::new(1, 3, 1), "1.4.0").is_err());
        }
        assert_eq!(fs::read(&exe).unwrap(), b"MZ ancien");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }
}
