// Données fictives pour le mode démo : un vol en saut quantique avec une mission suivie.
// Sert à voir l'interface sans le jeu. Rien ici ne vient du jeu.

import { t as tr } from "./i18n";
import type { TelemetryFrame, FieldReading, Availability } from "./types";

const on: Availability = { enabled: true, active: true };
const off: Availability = { enabled: true, active: false };
const na: Availability = { enabled: false, active: false };

function rd(value: number, unit: string | null, digits = 0, level: FieldReading["level"] = null): FieldReading {
  const bare = value.toFixed(digits);
  return { text: unit ? `${bare} ${unit}` : bare, bare, unit, value, max: null, on: null, level };
}
const lvl = (pct: number): FieldReading["level"] => (pct <= 10 ? "critical" : pct <= 25 ? "danger" : pct <= 40 ? "warning" : null);

function cruise(t: number): TelemetryFrame {
  const cycle = 90; // secondes par saut simulé
  const p = (t % cycle) / cycle;
  const travelling = p > 0.15 && p < 0.85;
  const aligning = p <= 0.15;
  const totalDist = 57.48e9; // Crusader → Port Tressler
  const remaining = travelling ? totalDist * (1 - (p - 0.15) / 0.7) : aligning ? totalDist : 0;
  const speed = travelling ? 0.2 * 299792458 * Math.sin(Math.PI * (p - 0.15) / 0.7) + 1200 : 185 + 20 * Math.sin(t / 3);
  const heading = (t * 6) % 360;
  const h2 = 0.62 - 0.0005 * (t % 200);
  const qf = 0.81 - 0.25 * Math.max(0, Math.min(1, (p - 0.15) / 0.7));
  const shields = 0.78 + 0.1 * Math.sin(t / 7);
  const hull = 0.93;
  const faces = [0.9, 0.55 + 0.2 * Math.sin(t / 4), 0.82, 0.18];
  const health = 0.86, oxygen = 0.97, hunger = 0.74, thirst = 0.62;

  const fields: Record<string, FieldReading> = {
    alt: rd(travelling ? 0 : 12480 + 30 * Math.sin(t), "m"),
    radar_alt: rd(travelling ? 0 : 3120 + 25 * Math.sin(t), "m"),
    vsi: rd(4.2 * Math.sin(t / 2), "m/s", 1),
    atmo_density: rd(travelling ? 0 : 0.412, "kg/m³", 3),
    h2_fuel: rd(h2 * 100, "%", 0, lvl(h2 * 100)),
    qt_fuel: rd(qf * 100, "%", 0, lvl(qf * 100)),
    hull: rd(hull * 100, "%", 0, lvl(hull * 100)),
    shields: rd(shields * 100, "%", 0, lvl(shields * 100)),
    health: rd(health * 100, "%", 0, lvl(health * 100)),
    oxygen: rd(oxygen * 100, "%", 0, lvl(oxygen * 100)),
    hunger: rd(hunger * 100, "%", 0, lvl(hunger * 100)),
    thirst: rd(thirst * 100, "%", 0, lvl(thirst * 100)),
    body_temp: rd(36.9, "°C", 1),
    heart_rate: rd(72 + 6 * Math.sin(t / 5), "BPM"),
    gravity: rd(0, "G", 2),
    pressure: rd(1013, "hPa"),
    ext_temp: rd(-187, "°C"),
    ambient_radiation: rd(0.02, "REM/s", 2),
  };

  return {
    // Horloge dix fois plus rapide : le voyage de démonstration dure une minute, sa vitesse calculée dépasserait sinon celle de la lumière.
    header: { sequence: Math.floor(t * 20), game_time_unix_ms: Math.round(t * 10_000) },
    has_actor: true,
    game: {
      state: "in_game", menu_open: false, game_mode: "",
      debug: { fps: 92 + 6 * Math.sin(t), frame_time_ms: 10.8, main_thread_ms: 7, render_thread_ms: 6, gpu_ms: 8, vram: { used_mb: 9420, budget_mb: 15200 },
        network: { ping_ms: 38, packet_loss_percent: 0.4, bits_per_second_in: 412_000, bits_per_second_out: 38_000 }, server: { fps: 27.4, min_frame_time_ms: 22, max_frame_time_ms: 61, hitch_count: 3 },
        universe_time_unix_ms: Date.now(), shard_id: "demo", shard_name: "EU-DEMO-040" },
    },
    actor: {
      vitals: {
        health: { current: health, max: 1 }, oxygen: { current: oxygen, max: 1 }, hunger: { current: hunger, max: 1 },
        thirst: { current: thirst, max: 1 }, body_temperature: { current: 36.9, max: 42 }, heart_rate: 72, gravity: 0,
        pressure: 1, intoxication_level: 0,
      },
      state: {
        locomotion: "seated", crew_role: "pilot", seat_name: tr("Siège pilote"), uec_balance: 1284530,
        operator_mode: travelling || aligning ? "quantum_navigation" : "flight",
        location: {
          hierarchy: [{ id: "stanton", display_name: "Stanton" }, { id: "crusader", display_name: "Crusader" },
            { id: "orison", display_name: "Orison" }],
          jurisdiction: { id: "crusader_ind", display_name: "Crusader Industries" }, armistice_zone: false,
        },
        tracked_contract: {
          revision: 1, pending: false,
          details: {
            contract_id: "demo", title: tr("Livraison : composants médicaux"), giver_name: "Covalex Shipping",
            current_objective: tr("Livrer 3/5 caisses à Port Tressler"), objectives_completed: 2, objectives_total: 5,
            ends_at_unix_ms: Date.now() + 1000 * (2400 - (t % 2400)),
          },
        },
        crime_stat: 0, player_name: "Pilote_Demo",
      },
      environment: { external_temperature: -187, ambient_radiation_rate: 0.02, breathable_atmosphere: false },
    },
    vehicle: {
      state: {
        name: "Cutlass Black", class_name: "DRAK_Cutlass_Black", manufacturer: "Drake Interplanetary", vehicle_type: "spaceship",
        lights_enabled: false, doors: { open_state: "closed", lock_state: "locked" },
        annunciators: { pwr: "nominal", wpn: "off", thr: "nominal", shld: faces[3] < 0.25 ? "minor_flashing" : "nominal",
          cool: "nominal", qdrv: travelling ? "minor_on" : "nominal", radr: "nominal", prox: "off", hit: "off", misl: "off" },
        flight: {
          state: { is_landed: false, gear: "retracted", vtol: null, transformation: null },
          settings: {
            ifcs_coupled: on, ifcs_esp: on, ifcs_gravity_compensation: on, ifcs_g_safe: on, ifcs_cruise_mode: off,
            ifcs_spacebreak_enables_boost: false, ifcs_speed_limiter: on, ifcs_proximity_assist: on,
            ifcs_proximity_assist_landing: on, ifcs_stability: on, ifcs_core: on, advanced_hud_enabled_scm: true,
            advanced_hud_enabled_nav: true, advanced_hud_labels: true, course_prediction: false, ifcs_wind_compensation: na,
            ifcs_g_safe_disabled_by_boost: false, ifcs_command_behaviour: na, flight_light_amplification: false,
          },
          instruments: {
            speed, hydrogen_fuel: h2, quantum_fuel: qf, g_meter: { current: 1 + 0.3 * Math.sin(t), max: 7.5 },
            boost: { engaged: false, output: 0, reserves: 0.74, critical: false },
            altitude: travelling ? null : 12480, radar_altitude: 3120, vertical_speed_indicator: 4.2,
            atmospheric_density: 0.412, heading,
          },
        },
        power: { powerplants: true, engines: true, weapons: false, coolers: true, life_support: true,
          gravity_generators: true, sensors: true, shield_generators: true, shield_emitters: true },
        shields: { level: shields, faces },
        health: hull,
        master_mode: { mode: "navigation", spooled: true },
        quantum_travel: {
          state: travelling ? "traveling" : aligning ? "aligning" : "idle",
          spool_ratio: aligning ? Math.min(1, p / 0.1) : travelling ? 1 : 0,
          calibration_ratio: aligning ? Math.min(1, p / 0.15) : travelling ? 1 : 0,
          destination: travelling || aligning ? { id: "port_tressler", display_name: "Port Tressler" } : null,
          eta_seconds: travelling ? ((0.85 - p) * cycle) : null,
          remaining_distance_m: travelling ? remaining : null,
        },
      },
    },
    weapons: { settings: { fallback_convergence_distance: false, magnified_ui: false, precision_lines: false, staggered_fire: false,
      use_lag_pips: false, use_single_pips: false, use_fading_pips: false, gimbals_locked: false },
      preset_index: 0, preset_name: tr("Toutes les armes"), weapons: guns(false), countermeasures: [{ cm_type: "Decoy", amount: 24 }, { cm_type: "Noise", amount: 6 }] },
    events: { events: [] },
    force_feedback: { angular: { x: { resistance: 0, damping: 0 }, y: { resistance: 0, damping: 0 }, z: { resistance: 0, damping: 0 } },
      linear: { x: { resistance: 0, damping: 0 }, y: { resistance: 0, damping: 0 }, z: { resistance: 0, damping: 0 } },
      gunfire: 0, stick_shaker: 0 },
    turret: { light_amplification: false },
    fields,
  };
}

/** Armement inventé : quatre canons dans le groupe actif, deux en tourelle hors du groupe. */
function guns(live: boolean) {
  const g = (name: string, contained_in_preset: boolean, ready_to_fire = live) => ({ name, is_powered: live, ready_to_fire, contained_in_preset });
  return [g("CF-337 Panther Repeater", true), g("CF-337 Panther Repeater", true), g("M5A Cannon", true), g("M5A Cannon", true, false),
    g("CF-227 Badger Repeater", false), g("CF-227 Badger Repeater", false)];
}

/** Sièges des scènes au sol. ATLS, Spartan et Dragonfly : relevés en jeu ; Nova et Ursa : noms supposés, sur le même modèle.
    La Dragonfly n'envoie que son siège pendant les 2 premières secondes. */
const SIEGES: Record<string, string> = {
  atls: "ARGO_ATLS_PowerSuit_SCItem_Seat_Driver_1", rover: "ANVL_Spartan_SCItem_Seat_Driver_1", dragonflysiege: "DRAK_Dragonfly_SCItem_Seat_Pilot_Pink_1",
  char: "TMBL_Nova_SCItem_Seat_Driver_1", ursa: "RSI_Ursa_SCItem_Seat_Driver_1", inconnu: "ABCD_Essai_SCItem_Seat_Driver_1",
};

/** Trame de démonstration. `scene` (?demo=…) montre une situation précise ; vide, le saut quantique habituel. */
export function demoFrame(t: number, scene = ""): TelemetryFrame {
  const f = cruise(t);
  if (!scene) return f;
  const v = f.vehicle.state, fl = v.flight!, ins = fl.instruments, a = f.actor.state;
  const set = (id: string, value: number, unit: string, digits = 0) => { f.fields[id] = rd(value, unit, digits, unit === "%" ? lvl(value) : null); };
  const food = (hunger: number, thirst: number) => {
    f.actor.vitals.hunger.current = hunger; f.actor.vitals.thirst.current = thirst;
    set("hunger", hunger * 100, "%"); set("thirst", thirst * 100, "%");
  };
  const ship = (hull: number, faces: number[], h2: number) => {
    const level = faces.reduce((x, y) => x + y, 0) / faces.length;
    v.health = hull; v.shields = { level, faces }; ins.hydrogen_fuel = h2;
    set("hull", hull * 100, "%"); set("shields", level * 100, "%"); set("h2_fuel", h2 * 100, "%");
  };
  // Au-dessus de Daymar, en vol normal
  v.quantum_travel = { state: "idle", spool_ratio: 0, calibration_ratio: 0, destination: null, eta_seconds: null, remaining_distance_m: null };
  v.master_mode = { mode: "scm", spooled: true }; v.annunciators!.qdrv = "nominal"; v.annunciators!.shld = "nominal"; v.annunciators!.wpn = "nominal";
  v.power!.weapons = true; ship(0.93, [0.98, 0.95, 1, 0.97], 0.62); f.weapons.weapons = guns(true); a.operator_mode = "flight";
  ins.speed = 214 + 6 * Math.sin(t); ins.altitude = 4180; set("alt", 4180, "m"); set("radar_alt", 1260, "m"); set("atmo_density", 0.081, "kg/m³", 3);
  a.location!.hierarchy = [{ id: "stanton", display_name: "Stanton" }, { id: "crusader", display_name: "Crusader" }, { id: "daymar", display_name: "Daymar" }];

  if (scene === "combat") {
    a.operator_mode = "combat"; ship(0.71, [0.62, 0, 0.44, 0.58], 0.55); v.annunciators!.misl = "major_flashing"; v.annunciators!.hit = "minor_flashing"; v.annunciators!.shld = "minor_on";
    ins.g_meter = { current: 5.8, max: 7.5 }; ins.boost = { engaged: true, output: 1, reserves: 0.38, critical: false };
    f.weapons.settings.gimbals_locked = true; f.weapons.countermeasures = [{ cm_type: "Decoy", amount: 4 }, { cm_type: "Noise", amount: 5 }];
  } else if (scene === "problemes") {
    ship(0.21, [0.3, 0.12, 0, 0.26], 0.14); food(0.36, 0.28); v.annunciators!.shld = "major_on"; v.annunciators!.thr = "minor_on";
  } else if (scene === "faim") food(0.36, 0.52);
  else if (scene === "carburant") ship(0.93, [0.98, 0.95, 1, 0.97], 0.18);
  else if (scene === "bouclier") ship(0.93, [0.98, 0, 0.9, 0.97], 0.62);
  else if (scene === "coque") ship(0.21, [0.98, 0.95, 1, 0.97], 0.62);
  else if (scene === "minage") {
    v.name = "Prospector"; v.class_name = "MISC_Prospector"; v.manufacturer = "MISC"; a.operator_mode = "mining"; ins.speed = 2; fl.state.vtol = "deployed";
    set("alt", 1870, "m"); set("radar_alt", 34, "m"); set("vsi", 0.3, "m/s", 1); f.weapons.weapons = []; f.weapons.countermeasures = [];
  } else if (scene === "atterrissage") {
    ins.speed = 18; fl.state.gear = "deployed"; fl.state.vtol = "deployed"; fl.settings.flight_light_amplification = true;
    fl.settings.ifcs_wind_compensation = on; fl.settings.ifcs_command_behaviour = off; set("radar_alt", 62, "m"); set("vsi", -3.4, "m/s", 1);
  } else if (scene === "corsair" || scene === "corsair-pose") {
    v.name = "Corsair"; v.class_name = "DRAK_Corsair";
    if (scene === "corsair-pose") { fl.state.gear = "deployed"; fl.state.is_landed = true; ins.speed = 0; }
  } else if (scene === "hull") { v.name = "Hull C"; v.class_name = "MISC_Hull_C"; v.manufacturer = "MISC"; }
  else if (scene === "m60") {
    // États vus en jeu le 24 décembre 2026, en mode combat : voyants quantique et refroidissement éteints, alors que les refroidisseurs tournent.
    v.name = "Origin M60"; v.class_name = "ORIG_m60"; v.manufacturer = "Origin Jumpworks"; a.operator_mode = "combat"; ship(0.96, [1, 1, 1, 1], 0.62);
    Object.assign(v.annunciators!, { wpn: "minor_on", cool: "off", qdrv: "off", prox: "nominal", hit: "nominal", misl: "nominal" });
  } else if (scene === "dragonfly") {
    // Valeurs relevées en jeu le 24 décembre 2026 : ni boucliers, ni moteur quantique, ni portes.
    Object.assign(v, { name: "Drake Dragonfly Star Kitten", class_name: "DRAK_Dragonfly_Pink", vehicle_type: "gravlev", health: 1, shields: null, doors: null, quantum_travel: null });
    Object.assign(v.annunciators!, { cool: "off", qdrv: "off", shld: "off", hit: "nominal", misl: "nominal", prox: "nominal" });
    Object.assign(v.power!, { gravity_generators: false, life_support: false, shield_emitters: false, shield_generators: false, coolers: true, engines: true, powerplants: true, sensors: true, weapons: true });
    Object.assign(ins, { speed: 23.87, heading: 315.2, altitude: null, radar_altitude: 7.17, hydrogen_fuel: 1, quantum_fuel: null, g_meter: { current: 1.45, max: 2.28 }, boost: { engaged: false, output: 0, reserves: 1, critical: false } });
    delete f.fields.shields; set("hull", 100, "%"); set("h2_fuel", 100, "%"); set("radar_alt", 7, "m");
    Object.assign(a, { seat_name: "DRAK_Dragonfly_SCItem_Seat_Pilot_Pink_1", operator_mode: "combat" });
    f.weapons.weapons = f.weapons.weapons.slice(0, 2).map((w) => ({ ...w, name: "APAR_BallisticScatterGun_S1", contained_in_preset: true, ready_to_fire: true }));
    f.weapons.countermeasures = [{ cm_type: "Decoy", amount: 5 }, { cm_type: "Noise", amount: 1 }];
  }
  else if (scene in SIEGES) {
    // Comme en jeu (rovers et ATLS relevés le 24 décembre 2026) : l'état du véhicule est vide, seul le siège arrive.
    Object.assign(v, { name: "", class_name: "", manufacturer: "", vehicle_type: "", flight: null, quantum_travel: null, master_mode: null, shields: null, doors: null, power: null, annunciators: null, health: null });
    Object.assign(a, { seat_name: SIEGES[scene], crew_role: scene === "atls" ? "unspecified" : "pilot", operator_mode: "combat" });
    f.weapons.weapons = []; f.weapons.countermeasures = [];
  }
  else if (scene === "pied") {
    Object.assign(v, { name: "", class_name: "", manufacturer: "", flight: null, quantum_travel: null, master_mode: null, shields: null, power: null, annunciators: null, health: null });
    Object.assign(a, { locomotion: "on_foot", seat_name: "", crew_role: "unspecified", operator_mode: null });
    f.weapons.weapons = []; f.weapons.countermeasures = []; food(0.36, 0.52);
  }
  return f;
}
