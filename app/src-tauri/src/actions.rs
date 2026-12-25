// Commandes envoyées au jeu par l'API de télémétrie (TriggerGameAction), et rien d'autre.
//
// Ajout à l'app. Licence du SDK, section 4 : seulement des commandes documentées, déclenchées volontairement par le
// joueur. Donc : une liste fermée (la page ne peut pas demander un nom d'action libre), un envoi par geste, jamais de
// nouvel essai automatique, et aucun appel depuis la réception des trames ni depuis le partage réseau.

use std::sync::atomic::{AtomicBool, Ordering};

use serde::{Deserialize, Serialize};

use tonic::Code;

use sc_telemetry_client::{list_triggerable_actions, trigger_game_action, ClientError, Link};

/// Interrupteur « Commandes », éteint au lancement du programme, puis réglé par la page selon les Options.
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

/// Ce que l'app sait commander. Exclus exprès : éjection, autodestruction, largage.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum System {
    Lights,
    Weapons,
    Engines,
    Shields,
    Power,
    Quantum,
    Doors,
    Locks,
    Ports,
    Gear,
    Nav,
    Coupled,
    Cruise,
    Gsafe,
    Esp,
    Limiter,
    Proximity,
    Gravity,
    Stability,
    Vtol,
}

impl System {
    const ALL: [System; 20] = [
        System::Lights, System::Weapons, System::Engines, System::Shields, System::Power, System::Quantum, System::Doors, System::Locks, System::Ports, System::Gear, System::Nav,
        System::Coupled, System::Cruise, System::Gsafe, System::Esp, System::Limiter, System::Proximity, System::Gravity, System::Stability, System::Vtol,
    ];

    /// Actions du jeu pour activer et désactiver. Deux actions explicites dès que le jeu en a : une trame en retard ne peut
    /// alors pas inverser l'intention. Croisière, ESP et quantique n'ont qu'une bascule ;
    /// les ports d'armes en utilisent une car leur état est inconnu, les verrous parce que les actions explicites restaient sans effet.
    fn actions(self) -> (&'static str, &'static str) {
        match self {
            System::Lights => ("v_lights_on", "v_lights_off"),
            System::Weapons => ("v_power_set_weapons_on", "v_power_set_weapons_off"),
            System::Engines => ("v_power_set_thrusters_on", "v_power_set_thrusters_off"),
            System::Shields => ("v_power_set_shields_on", "v_power_set_shields_off"),
            // Alimentation générale : le jeu n'a pas de commande pour la centrale seule.
            System::Power => ("v_power_set_on", "v_power_set_off"),
            // Engage ou désengage le moteur ; le saut se lance avec la touche du jeu.
            System::Quantum => ("v_toggle_qdrive_engagement", "v_toggle_qdrive_engagement"),
            System::Doors => ("v_open_all_doors", "v_close_all_doors"),
            // Essai : v_lock_all_doors / v_unlock_all_doors sont partis sans refus affiché ni changement d'état chez un joueur (1.0.1).
            System::Locks => ("v_toggle_all_doorlocks", "v_toggle_all_doorlocks"),
            // Emplacements d'armes et de composants. Le jeu ne donne pas leur état : une seule bascule.
            System::Ports => ("v_toggle_all_portlocks", "v_toggle_all_portlocks"),
            System::Gear => ("v_deploy_landing_system", "v_retract_landing_system"),
            System::Nav => ("v_master_mode_set_nav", "v_master_mode_set_scm"),
            // Le jeu commande le découplage : le sens est inversé.
            System::Coupled => ("v_ifcs_vector_decoupling_off", "v_ifcs_vector_decoupling_on"),
            System::Cruise => ("v_ifcs_throttle_swap_mode", "v_ifcs_throttle_swap_mode"),
            System::Gsafe => ("v_ifcs_gsafe_on", "v_ifcs_gsafe_off"),
            System::Esp => ("v_ifcs_toggle_esp", "v_ifcs_toggle_esp"),
            System::Limiter => ("v_ifcs_speed_limiter_on", "v_ifcs_speed_limiter_off"),
            System::Proximity => ("v_ifcs_proximity_assist_on", "v_ifcs_proximity_assist_off"),
            System::Gravity => ("v_ifcs_gravity_compensation_on", "v_ifcs_gravity_compensation_off"),
            System::Stability => ("v_ifcs_stability_on", "v_ifcs_stability_off"),
            System::Vtol => ("v_vtol_on", "v_vtol_off"),
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Command {
    system: System,
    on: bool,
}

impl Command {
    fn action(self) -> &'static str {
        let (on, off) = self.system.actions();
        if self.on { on } else { off }
    }
}

/// Systèmes dont le jeu annonce les deux sens.
pub async fn available(link: &Link) -> Result<Vec<System>, ClientError> {
    let list = list_triggerable_actions(link).await?;
    let has = |name: &str| list.iter().any(|a| a.action_name == name);
    Ok(System::ALL.into_iter().filter(|s| has(s.actions().0) && has(s.actions().1)).collect())
}

#[derive(Debug, Serialize)]
pub struct Report {
    /// "ok", un refus du jeu ("map_inactive", "filtered"…), ou "disabled", "not_connected", "error", "unknown".
    pub status: String,
    pub detail: Option<String>,
}

impl Report {
    fn new(status: &str, detail: Option<String>) -> Self {
        Self { status: status.into(), detail }
    }
}

/// Envoie une commande, une seule fois. `link` : None tant que le jeu n'envoie pas de trames.
///
/// La liste du jeu n'est pas redemandée ici : pendant cette attente, le joueur pourrait changer de véhicule et la commande
/// partirait vers le mauvais. La page l'a déjà lue, et le jeu refuse lui-même une action qu'il ne connaît pas.
pub async fn send(enabled: &Enabled, link: Option<Link>, command: Command) -> Report {
    if !enabled.get() {
        return Report::new("disabled", None);
    }
    let Some(link) = link else { return Report::new("not_connected", None) };
    match trigger_game_action(&link, command.action(), None).await {
        Ok(status) => Report::new(&status.as_str_name().trim_start_matches("TRIGGER_GAME_ACTION_STATUS_").to_ascii_lowercase(), None),
        Err(e @ ClientError::Unauthenticated { .. }) => Report::new("error", Some(e.to_string())),
        // Commandes éteintes dans le jeu : refus certain.
        Err(ClientError::Rpc(s)) if matches!(s.code(), Code::PermissionDenied | Code::FailedPrecondition | Code::Unimplemented) => Report::new("error", Some(s.to_string())),
        // Réponse perdue ou trop tardive : le jeu a peut-être exécuté la commande.
        Err(e) => Report::new("unknown", Some(e.to_string())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sc_telemetry_client::connect;
    use sc_telemetry_mock::MockServer;
    use sc_telemetry_proto::v1::TriggerGameActionStatus as Status;

    const LIGHTS: [(&str, &str); 2] = [("v_lights_on", "lights_controller"), ("v_lights_off", "lights_controller")];

    const LIGHTS_ON: Command = Command { system: System::Lights, on: true };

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
        for system in System::ALL {
            let (yes, no) = system.actions();
            for (on_, action) in [(true, yes), (false, no)] {
                let mock = MockServer::builder().actions([(yes, "x"), (no, "x")]).start().await;
                assert_eq!(run(&on(), &mock, Command { system, on: on_ }).await, ("ok".into(), vec![action.into()]));
            }
        }
    }

    #[tokio::test]
    async fn off_by_default_and_never_without_the_game() {
        let mock = MockServer::builder().actions(LIGHTS).start().await;
        assert_eq!(run(&Enabled::default(), &mock, LIGHTS_ON).await, ("disabled".into(), vec![]));
        assert_eq!(send(&on(), None, LIGHTS_ON).await.status, "not_connected");
    }

    #[tokio::test]
    async fn no_substitute_when_the_action_is_missing() {
        let mock = MockServer::builder().actions([("v_lights", "x")]).trigger_status(Status::UnknownAction).start().await;
        assert_eq!(run(&on(), &mock, LIGHTS_ON).await, ("unknown_action".into(), vec!["v_lights_on".into()]));
        let mock = MockServer::builder().actions(LIGHTS).fail_trigger(Code::PermissionDenied, "éteint").start().await;
        assert_eq!(run(&on(), &mock, LIGHTS_ON).await, ("error".into(), vec!["v_lights_on".into()]));
    }

    #[tokio::test]
    async fn refusals_and_lost_answers_are_reported_without_retry() {
        for (status, name) in [(Status::MapInactive, "map_inactive"), (Status::Filtered, "filtered"), (Status::RateLimited, "rate_limited"), (Status::Failed, "failed")] {
            let mock = MockServer::builder().actions(LIGHTS).trigger_status(status).start().await;
            assert_eq!(run(&on(), &mock, LIGHTS_ON).await, (name.into(), vec!["v_lights_on".into()]));
        }
        let mock = MockServer::builder().actions(LIGHTS).fail_trigger(Code::Unavailable, "coupure").start().await;
        assert_eq!(run(&on(), &mock, LIGHTS_ON).await, ("unknown".into(), vec!["v_lights_on".into()]));
    }

    #[tokio::test]
    async fn only_systems_with_both_directions_are_offered() {
        let mock = MockServer::builder().actions([("v_lights_on", "x"), ("v_lights_off", "x"), ("v_open_all_doors", "x"), ("v_ifcs_toggle_esp", "x"), ("v_eject", "x")]).start().await;
        let link = connect(&mock.addr().to_string(), None).await.unwrap();
        assert_eq!(available(&link).await.unwrap(), vec![System::Lights, System::Esp]);
        assert!(mock.counters().trigger_calls.is_empty(), "demander la liste n'envoie rien");
    }

    #[test]
    fn the_page_cannot_name_another_action() {
        assert!(serde_json::from_str::<Command>(r#"{"system":"lights","on":true}"#).is_ok());
        for bad in [r#"{"system":"v_eject","on":true}"#, r#"{"system":"powerplant","on":false}"#, r#"{"system":"self_destruct","on":true}"#, r#"{"system":"lights"}"#,
            r#"{"system":"lights","on":true,"hold_ms":5000}"#, "\"v_self_destruct\"", "{}", "null"] {
            assert!(serde_json::from_str::<Command>(bad).is_err(), "{bad}");
        }
    }
}
