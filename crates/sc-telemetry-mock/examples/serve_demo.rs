//! Test local : un faux serveur de jeu qui envoie 60 s de trames réalistes (saut quantique, mission),
//! avec la phrase de passe "demo-pass". Affiche l'adresse à donner à l'app.
//! Lancer : cargo run -p sc-telemetry-mock --example serve_demo

use std::time::Duration;

use sc_telemetry_mock::MockServer;
use sc_telemetry_proto::v1::*;

fn frame(i: u64) -> TelemetryStreamResponse {
    let t = i as f32 * 0.05;
    let p = (t / 60.0).min(1.0);
    let travelling = p > 0.2;
    let loc = |id: &str, name: &str| LocationName { id: id.into(), display_name: name.into() };
    let ann = |s: vehicle_annunciator::AnnunciatorState| s as i32;
    use vehicle_annunciator::AnnunciatorState as A;
    TelemetryStreamResponse {
        header: Some(FrameHeader { sequence: i, game_time_unix_ms: 1_800_000_000_000 + (i as i64) * 50 }),
        game: Some(GameFrame { state: GameState::InGame as i32, menu_open: false, game_mode: "PU".into(), debug: None }),
        vehicle: Some(VehicleFrame {
            state: Some(VehicleState {
                name: "Constellation Andromeda".into(),
                class_name: "RSI_Constellation_Andromeda".into(),
                manufacturer: "Roberts Space Industries".into(),
                r#type: VehicleType::Spaceship as i32,
                lights_enabled: true,
                doors: None,
                annunciators: Some(VehicleAnnunciator {
                    pwr: ann(A::Nominal), wpn: ann(A::Nominal), thr: ann(A::Nominal), shld: ann(A::MajorFlashing),
                    cool: ann(A::Nominal), qdrv: ann(if travelling { A::MinorOn } else { A::Nominal }),
                    radr: ann(A::Nominal), prox: ann(A::Off), hit: ann(A::Off), misl: ann(A::Off),
                }),
                flight: Some(VehicleFlight {
                    state: Some(VehicleFlightState {
                        is_landed: false,
                        gear: Some(VehicleComponentDeploymentState::Retracted as i32),
                        vtol: None,
                        transformation: None,
                    }),
                    settings: None,
                    instruments: Some(VehicleFlightInstruments {
                        speed: if travelling { 4.0e7 } else { 220.0 },
                        hydrogen_fuel: 0.18,
                        quantum_fuel: Some(0.66 - 0.2 * p),
                        g_meter: Some(Gauge { current: 1.1, max: 6.0 }),
                        boost: Some(VehicleThrusterBoost { engaged: false, output: 0.0, reserves: 0.9, critical: false }),
                        altitude: None,
                        radar_altitude: 0.0,
                        vertical_speed_indicator: 0.0,
                        atmospheric_density: 0.0,
                        heading: (t * 10.0) % 360.0,
                    }),
                }),
                power: Some(VehiclePowerState {
                    powerplants: true, engines: true, weapons: true, coolers: true, life_support: true,
                    gravity_generators: true, sensors: true, shield_generators: true, shield_emitters: false,
                }),
                shields: Some(VehicleShields { level: 0.42, faces: vec![0.7, 0.05] }),
                health: Some(0.61),
                master_mode: Some(VehicleMasterModeState { mode: VehicleMasterMode::Navigation as i32, spooled: true }),
                quantum_travel: Some(VehicleQuantumTravel {
                    state: if travelling { QuantumTravelState::Traveling } else { QuantumTravelState::Aligning } as i32,
                    spool_ratio: if travelling { 1.0 } else { p * 5.0 },
                    calibration_ratio: if travelling { 1.0 } else { p * 5.0 },
                    destination: Some(loc("ArcCorp", "ArcCorp")),
                    eta_seconds: travelling.then_some(48.0 * (1.0 - p)),
                    remaining_distance_m: travelling.then_some(2.1e10 * (1.0 - p as f64)),
                }),
            }),
        }),
        actor: Some(ActorFrame {
            vitals: Some(ActorVitals {
                health: Some(Gauge { current: 64.0, max: 100.0 }),
                oxygen: Some(Gauge { current: 0.92, max: 1.0 }),
                hunger: Some(Gauge { current: 70.0, max: 100.0 }),
                thirst: Some(Gauge { current: 55.0, max: 100.0 }),
                body_temperature: Some(Gauge { current: 37.1, max: 45.0 }),
                heart_rate: 88.0,
                gravity: 1.0,
                pressure: 1.0,
                intoxication_level: 1,
            }),
            state: Some(ActorState {
                locomotion: ActorLocomotionState::Seated as i32,
                crew_role: ActorCrewRole::Pilot as i32,
                seat_name: "Pilot seat".into(),
                uec_balance: 2_450_310,
                operator_mode: Some(ActorOperatorMode::QuantumNavigation as i32),
                location: Some(ActorLocation {
                    hierarchy: vec![loc("Stanton", "Stanton"), loc("Hurston", "Hurston"), loc("Lorville", "Lorville")],
                    jurisdiction: Some(loc("HurstonDynamics", "Hurston Dynamics")),
                    armistice_zone: true,
                }),
                tracked_contract: Some(ActorContract {
                    revision: 3,
                    details: Some(ContractDetails {
                        contract_id: "c1".into(),
                        title: "Bounty: Vaughn".into(),
                        giver_name: "Crusader Security".into(),
                        current_objective: Some(ContractObjective { text: "Neutralize the target near ArcCorp".into() }),
                        objectives_completed: 1,
                        objectives_total: 3,
                        ends_at_unix_ms: None,
                    }),
                }),
                crime_stat: 2,
                player_name: "TestPilot".into(),
            }),
            environment: Some(ActorEnvironment { external_temperature: -120.0, ambient_radiation_rate: 0.0, breathable_atmosphere: false }),
        }),
        ..TelemetryStreamResponse::default()
    }
}

#[tokio::main]
async fn main() {
    let server = MockServer::builder()
        .frames((0..1200).map(frame))
        .interval(Duration::from_millis(50))
        .passphrase("demo-pass")
        .start()
        .await;
    println!("MOCK_ADDR={}", server.addr());
    tokio::time::sleep(Duration::from_secs(3600)).await;
}
