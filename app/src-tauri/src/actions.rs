// Commandes envoyées au jeu par l'API de télémétrie (TriggerGameAction), et rien d'autre.
//
// Ajout à l'app. Licence du SDK, section 4 : seulement des commandes documentées, déclenchées volontairement par le
// joueur. Donc : une liste fermée (la page ne peut pas demander un nom d'action libre), un envoi par geste, jamais de
// nouvel essai automatique, et aucun appel depuis la réception des trames ni depuis le partage réseau.
//
// Version d'essai : lumières seulement, pour savoir si le jeu accepte un clic fait hors de sa fenêtre.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use serde::{Deserialize, Serialize};

use sc_telemetry_client::{list_triggerable_actions, trigger_game_action, ClientError, Link};

/// Interrupteur « Commandes », éteint à chaque lancement de l'app.
#[derive(Default)]
pub struct Enabled(AtomicBool);

impl Enabled {
    pub fn set(&self, on: bool) {
        self.0.store(on, Ordering::SeqCst);
    }
    pub fn get(&self) -> bool {
        self.0.load(Ordering::SeqCst)
    }
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Command {
    LightsOn,
    LightsOff,
}

impl Command {
    fn action(self) -> &'static str {
        match self {
            Command::LightsOn => "v_lights_on",
            Command::LightsOff => "v_lights_off",
        }
    }
}

#[derive(Debug, Serialize)]
pub struct Report {
    /// "ok", un refus du jeu ("map_inactive", "filtered"…), ou "disabled", "not_connected", "not_listed", "error", "unknown".
    pub status: String,
    pub detail: Option<String>,
    /// Durée de l'appel au jeu, en millisecondes.
    pub rpc_ms: Option<u64>,
}

impl Report {
    fn new(status: &str, detail: Option<String>) -> Self {
        Self { status: status.into(), detail, rpc_ms: None }
    }
}

/// Envoie une commande, une seule fois. `link` : None tant que le jeu n'envoie pas de trames.
pub async fn send(enabled: &Enabled, link: Option<Link>, command: Command) -> Report {
    if !enabled.get() {
        return Report::new("disabled", None);
    }
    let Some(link) = link else { return Report::new("not_connected", None) };
    let action = command.action();
    match list_triggerable_actions(&link).await {
        Err(e) => return Report::new("error", Some(e.to_string())),
        Ok(list) if !list.iter().any(|a| a.action_name == action) => return Report::new("not_listed", Some(format!("{} actions", list.len()))),
        Ok(_) => {}
    }
    // Éteint pendant la question précédente : rien ne part.
    if !enabled.get() {
        return Report::new("disabled", None);
    }
    let start = Instant::now();
    let mut report = match trigger_game_action(&link, action, None).await {
        Ok(status) => Report::new(&status.as_str_name().trim_start_matches("TRIGGER_GAME_ACTION_STATUS_").to_ascii_lowercase(), None),
        Err(e @ ClientError::Unauthenticated { .. }) => Report::new("error", Some(e.to_string())),
        // Réponse perdue ou trop tardive : le jeu a peut-être exécuté la commande.
        Err(e) => Report::new("unknown", Some(e.to_string())),
    };
    report.rpc_ms = Some(start.elapsed().as_millis() as u64);
    report
}

/// La fenêtre active est-elle celle de cette app ? None hors de Windows.
pub fn own_window_active() -> Option<bool> {
    #[cfg(windows)]
    {
        use windows::Win32::System::Threading::GetCurrentProcessId;
        use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
        let mut pid = 0;
        unsafe { GetWindowThreadProcessId(GetForegroundWindow(), Some(&mut pid)) };
        Some(pid == unsafe { GetCurrentProcessId() })
    }
    #[cfg(not(windows))]
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use sc_telemetry_client::connect;
    use sc_telemetry_mock::MockServer;
    use sc_telemetry_proto::v1::TriggerGameActionStatus as Status;
    use tonic::Code;

    const LIGHTS: [(&str, &str); 2] = [("v_lights_on", "lights_controller"), ("v_lights_off", "lights_controller")];

    fn on() -> Enabled {
        let e = Enabled::default();
        e.set(true);
        e
    }

    async fn run(enabled: &Enabled, mock: &MockServer, command: Command) -> (String, Vec<String>) {
        let link = connect(&mock.addr().to_string(), None).await.unwrap();
        let report = send(enabled, Some(link), command).await;
        let counters = mock.counters();
        assert!(counters.trigger_holds.iter().all(Option::is_none), "aucun maintien");
        (report.status, counters.trigger_calls)
    }

    #[tokio::test]
    async fn one_click_sends_one_explicit_action() {
        for (command, action) in [(Command::LightsOn, "v_lights_on"), (Command::LightsOff, "v_lights_off")] {
            let mock = MockServer::builder().actions(LIGHTS).start().await;
            assert_eq!(run(&on(), &mock, command).await, ("ok".into(), vec![action.into()]));
        }
    }

    #[tokio::test]
    async fn off_by_default_and_never_without_the_game() {
        let mock = MockServer::builder().actions(LIGHTS).start().await;
        assert_eq!(run(&Enabled::default(), &mock, Command::LightsOn).await, ("disabled".into(), vec![]));
        assert_eq!(send(&on(), None, Command::LightsOn).await.status, "not_connected");
    }

    #[tokio::test]
    async fn no_substitute_when_the_action_is_missing() {
        let mock = MockServer::builder().actions([("v_lights_off", "lights_controller"), ("v_lights", "lights_controller")]).start().await;
        assert_eq!(run(&on(), &mock, Command::LightsOn).await, ("not_listed".into(), vec![]));
        let mock = MockServer::builder().fail_list_actions(Code::Unavailable, "éteint").start().await;
        assert_eq!(run(&on(), &mock, Command::LightsOn).await, ("error".into(), vec![]));
    }

    #[tokio::test]
    async fn refusals_and_lost_answers_are_reported_without_retry() {
        for (status, name) in [(Status::MapInactive, "map_inactive"), (Status::Filtered, "filtered"), (Status::RateLimited, "rate_limited"), (Status::Failed, "failed")] {
            let mock = MockServer::builder().actions(LIGHTS).trigger_status(status).start().await;
            assert_eq!(run(&on(), &mock, Command::LightsOn).await, (name.into(), vec!["v_lights_on".into()]));
        }
        let mock = MockServer::builder().actions(LIGHTS).fail_trigger(Code::Unavailable, "coupure").start().await;
        assert_eq!(run(&on(), &mock, Command::LightsOn).await, ("unknown".into(), vec!["v_lights_on".into()]));
    }

    #[test]
    fn the_page_cannot_name_another_action() {
        assert!(serde_json::from_str::<Command>("\"lights_on\"").is_ok());
        for bad in ["\"v_lights_on\"", "\"v_eject\"", "\"v_self_destruct\"", "\"\"", "{}", "null"] {
            assert!(serde_json::from_str::<Command>(bad).is_err(), "{bad}");
        }
    }
}
