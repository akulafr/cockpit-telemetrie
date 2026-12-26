# STARPIT Telemetry

[Français](README.md) · **English**

A Windows dashboard that shows live information about your ship and character in Star Citizen.
Clicking its indicators controls the ship, if you allow it in the game. It reads the game's local telemetry service on your PC, and can also be displayed on a phone or tablet
on the same network. Free and non-commercial. The app is available in English and French.

![Full view](docs/captures/en/bureau.png)

<sub>Screenshots taken with fictional data, without the game.</sub>

**Unofficial tool, not affiliated with Cloud Imperium Games.** It is based on the Telemetry Viewer from the
Star Citizen SDK 5.0.4. The app acts on the game only when you click, with
commands provided by this service. It never triggers anything by itself.

> This project is unofficial and independent. It is neither endorsed nor supported by Roberts Space Industries
> or Cloud Imperium Games.

## Quick start

1. **Download the app**: the zip from the latest [Release](https://github.com/akulafr/cockpit-telemetrie/releases/latest), extract it, start the exe.
   Details: [Get the exe](#2-get-the-exe).
2. **Connect the app to the game**: click "Set up the game automatically…", check the game folder, then **Apply**. Restart the game if it was already running.
   In the game, copy the passphrase (**Options > Comms, FOIP, VR & Head Tracking**) and paste it in the app. Details, and how to do it by hand: [Enable telemetry in the game](#1-enable-telemetry-in-the-game).
3. **To show it elsewhere** (optional), turn on **Share** in the app on the gaming PC, then:
   - phone or tablet: scan the QR code. See [Sharing to a phone or tablet](#sharing-to-a-phone-or-tablet-local-network);
   - another PC: open the app there, click "Gaming PC found" and type the code. See [On a second PC](#on-a-second-pc).

4. **To control the ship by clicking** (optional), turn on "Game Telemetry Actions" in the game. See [Controlling the ship](#controlling-the-ship).

To see the interface without the game: **Demo mode**, on the connection screen.

## What it shows

| Panel | Content |
|---|---|
| Ship | Flight (shown at the controls): speed (worked out, with "≈", during quantum travel), heading (compass), altitude, radar altitude, vertical speed, G, atmo density, landing gear, hydrogen, quantum fuel, boost, master mode, IFCS. Status: name, manufacturer, hull, shields by face around the ship's silhouette, system power (on, off, orange or red when there is a problem; for weapons and shields, a minor issue is ignored when hull and shields are at 100% and every weapon is ready), lights, doors, wings or arms open or closed. Power, lights and IFCS are icons: their name and state show on hover, or on tap on a phone |
| Navigation | Position (system › planet › location), armistice zone, jurisdiction, quantum travel (destination, time, distance, progress, spool, calibration), tracked mission |
| Character | Name, CrimeStat, aUEC balance, health, oxygen, hunger, thirst, temperature, heart rate, gravity, pressure, radiation, atmosphere, session earnings (spending included, while the app is open), seat. At the controls of a ship, reduced to temperature, hunger and thirst |
| Weapons | Shown at the controls: weapons ready to fire, name and state of each weapon, decoys and noise |
| Map | Stanton, Pyro and Nyx, with your approximate position and quantum route |

<table><tr>
<td><img src="docs/captures/en/demi-ecran.png" alt="Half screen" width="420"></td>
<td><img src="docs/captures/en/telephone.png" alt="Phone" width="230"></td>
<td><img src="docs/captures/boucliers.png" alt="Shields by face" width="260"></td>
</tr><tr>
<td align="center">Half screen (auto zoom)</td><td align="center">Phone (sharing)</td><td align="center">Shields by face</td>
</tr></table>

**Colours:** the **Options** menu (gear) offers a dark or a light look (high contrast; the map stays dark), each in five colours: blue, red, purple, yellow and green. Alerts are red, or blue with the red colour.
The map background is a separate setting for each system (Stanton, Pyro, Nyx). Your choices are kept on each device.

<img src="docs/captures/en/theme-clair.png" alt="Light theme" width="420">

### Controlling the ship

<img src="docs/captures/en/commandes.png" alt="Clickable indicators and door buttons" width="520">

In the app on the gaming PC, clicking an indicator acts in the game: lights, weapons, engines, shields, power plant, quantum drive,
landing gear, VTOL, SCM / NAV mode and flight aids (IFCS). Next to the doors, one button opens and closes the doors, and another
locks or unlocks the weapon ports. The game does not give their state: green (locked) and red (unlocked) are estimated from your
last click, and wrong if you change them with your joystick or on board. A tooltip says what the click will do.

- **Turn it on in the game**: Options > Comms, "Game Telemetry Actions", or the "Enable commands" box in the app's
  [game setup](#1-enable-telemetry-in-the-game).
- **Power plant**: a click shuts down or powers **the whole ship**, even in flight. The game has no command for the power plant alone.
- **Quantum drive**: a click engages or disengages it. The jump itself is still started with the game's key.
- **To stop controlling anything**: **Options** menu, untick "Make the indicators clickable".
- Nothing is sent if the game data is late or the state is unknown, and the app never sends a command again by itself.
- The phone and the second PC remain read-only.

**Confirmed in the game:** the lights and VTOL. The other commands have not all been confirmed in the game yet.

**Destination before the jump:** the game only sends its name once the jump has started. Until then, the app shows "Selected on the map: …" when it knows the name of the last place
selected on the game's map: planets, moons, and ground locations already approached since the game was started. A target picked directly in the HUD is not detected.

**Alerts:** a frame turns red when something runs low: fuel, shields, food or water. A low hull turns its bar and the silhouette red.
The thresholds can be set in **Options**, and so can the unit for long distances: gigametres (Gm, default, as in the game) or kilometres ("45.2M km" for 45.2 million km).

**Session log** (button left of the gear): income, spending, quantum jumps, locations, ships, deaths and CrimeStat, with the session's balance.
The app builds it while it is open, even minimized, and keeps the latest sessions on the device. The game does not say why your balance changes.
On the gaming PC, it also notes the **blueprints you receive** (game in English).
On a phone, it stops while the screen is locked.

**Server details**: click the FPS at the top (the ping, in a small window or on a phone) to see server performance, ping and packet loss.
This needs the "FPS and ping statistics" option (see [below](#1-enable-telemetry-in-the-game)).

<img src="docs/captures/en/journal.png" alt="Session log" width="480">

### System map

![Map of Stanton during quantum travel](docs/captures/en/carte.png)

Top view of Stanton, Pyro and Nyx: star, planets, moons, cities, stations, jump points,
and ground locations when you zoom in. The map follows your position and switches by itself to the system you are in.

- **Your position is approximate**: telemetry only gives location names. The app places you on the location it
  recognizes (station or city: accurate; planet or moon: on the body itself, marked "≈").
- **During quantum travel**, the route is drawn from the departure point to the destination, and your position is estimated
  from the remaining distance. If the departure point is unknown, a circle shows the possible positions.
- **On foot or in a ground vehicle**, the view moves closer to the planet or moon, and a "Nearby" mini-map shows the 5 closest ground locations
  (direction and distance). It is not an interior map: the game does not send its minimap.
- **Zoom**: mouse wheel, **+ / −** buttons, + and − keys, double-click, or pinch. Planets and moons are to scale
  once you get close.
- **Ground locations**: zoom in on a planet or moon. The **Places ▾** menu chooses what is shown:
  - **Outposts**: outposts, shelters, mines, farms (shown by default).
  - **Facilities and hidden sites**: Onyx facilities, bunkers, derelict outposts on Pyro, 25 guild halls on
    Nyx I (shown by default).
  - **Wrecks and race tracks**: Stanton only, from a player survey made in **May 2022 (3.17)** and not checked
    since. Hidden by default: some may have moved or disappeared.
  - **Nyx I** (5.0): 99 areas, shown with the outposts, and 874 other sites (mines, campsites, labs…) that
    appear when you zoom in close on an area. A second click on the planet takes you down to its surface.
- **Look of planets and moons**: the textures are computed by the app, with colors inspired by the game and invented
  terrain. A coastline or crater drawn on the map does not match anything in the game.
- **In deep space**, only the system is known: the map says so and does not place you at random.
- **Moving around**: drag the map. Clicking a location shows its card (distance to the star and distance from you);
  on a planet or moon, the view also moves closer.
- **Out of view**: a "YOU" arrow at the edge of the map shows your direction and distance; clicking it centers on you.
- **Buttons**: **Follow** centers on you again, **System** shows the whole system, **Places ▾** filters ground locations,
  **⛶** makes the map fill the window.
- **Your exact position in space**: type `/showlocation` in the game chat, then click **⌖ My position** (app on the gaming PC).
  The map marks your position, and a location's card gives the distance and the height difference. The app reads the clipboard only on that click
  and keeps only these coordinates. The position does not follow the ship: do it again to update it. Distances to ground locations
  are not computed. Checked against a real position in Nyx, and against
  the one published by Quantum for Pyro. Not yet checked in Stanton.
- **Points and heading**: **Points ▾** saves your position under a name you choose, on this device. Pick a point, or **Go there** on a ground
  location's card: the map shows the heading to follow, the distance and how far to turn, and the ship's compass carries a green marker.
  Your position must be known on the same planet or moon. After decoupled flight, a warning says the heading may be wrong.
  Nothing is sent to the game. Not checked in game yet.
- **Data**: positions extracted from the game files by the community
  ([scunpacked-data](https://github.com/StarCitizenWiki/scunpacked-data), Star Citizen Wiki). They are
  **not included** in this repository: the app downloads them the first time the map is shown, then keeps them in a cache
  (works offline afterwards, updated automatically every week or with ↻).
  The Nyx I locations come from [Quantum](https://github.com/Sammmy1036/Quantum) (Sammmy1036), who extracted them from the
  game files; they are downloaded the same way and remain the property of Cloud Imperium Games.
  The wrecks and race tracks come from
  [Star-Citizen-Navigation](https://github.com/Valalol/Star-Citizen-Navigation) (Valalol, MIT license) and are included in the app.
  Weapon names (4.10.3 equipment) also come from scunpacked-data, are included in the app and remain the property of
  Cloud Imperium Games.

![On foot on Daymar, with ground locations, the Places menu and the Nearby list](docs/captures/en/lieux.png)

<sub>On foot on Daymar, with ground locations shown. Fictional player position.</sub>

**No radar and no planned route:** the game does not send this data in this version of the API. The map above is built separately,
from the positions of the locations.

### Ground vehicles

**Rovers: no driving telemetry yet.** At the wheel, the game only sends your seat, your role and, depending on the
vehicle, the mode and weapons. It does not send speed, heading, hull, power or shields, so the app cannot show them.
Observed in game on December 24, 2026 with the Auxilia and the Greycat MDC.
The SDK has fields for this data, so it could come with a game update: the app would then show it in a Vehicle panel.

**Hoverbikes:** the Drake Dragonfly does send its state (observed in game the same day). The app shows speed, hull, power, weapons and environment (oxygen, atmosphere, temperature, pressure, radiation).
Other hoverbikes have not been tested.

## 1. Enable telemetry in the game

**Optional.** The app only edits `user.cfg` if you ask it to: detection only reads, and nothing is written until you click **Apply**. You can also do everything by hand (see below).

**Easiest way:** in the app, open **Options** (gear), then **Configure the game…** (or "Set up the game automatically…" on the connection screen).
The app looks for the game folder (the one that contains `Data.p4k`, for example `…\StarCitizen\LIVE`), or you
choose it with **Browse…**, then **Apply** writes the settings to `user.cfg`:

<img src="docs/captures/en/reglage-jeu.png" alt="Game setup window" width="480">

- `server.game.telemetry.enabled = 1` (telemetry enabled);
- optionally, FPS and ping statistics (`server.game.telemetry.debug.displayinfo = 1`).

Only these lines are changed, and the original is copied to `user.cfg.bak` before the first change. The game reads
`user.cfg` when it starts: restart it if it is already running. If Windows refuses to write (game installed in
`Program Files`), start the app once with "Run as administrator" to apply.

**By hand:** add this line to the `user.cfg` file in the game's installation folder (create it if it does not exist):

```
server.game.telemetry.enabled = 1
```

To see FPS and ping in the top bar, also add `server.game.telemetry.debug.displayinfo = 1`.

**Either way**, then start the game and copy the passphrase from **Options > Comms, FOIP, VR & Head Tracking**
("Game Telemetry Passphrase" button), and paste it in the app's connection screen. The app does not create it and does not read it from `user.cfg`. Keep it to yourself: it gives access to your data.

## 2. Get the exe

**Easiest way:** the [Releases](https://github.com/akulafr/cockpit-telemetrie/releases) page, latest version.
Download the `STARPIT-telemetrie-v…` zip (e.g. `STARPIT-telemetrie-v1.0.2.zip`) and
extract it: it contains the exe and the license texts. The exe runs on its own, with no installation. It uses WebView2, already included in Windows 11.

**Automatic updates**: at each launch, the app checks for a newer Release. If there is one, it downloads
the zip, verifies its checksum, replaces the exe and the license texts in its folder, then restarts by itself. If you have already
started using it, it offers to restart instead of doing it on its own.
The window title shows the current version (e.g. "STARPIT Telemetry v1.0.2").
Offline, or if GitHub does not respond, it starts normally and tries again next time.
To turn this off: on the connection screen, untick "Update the app automatically at launch".

**App in a protected folder** (`Program Files`, for example): the app shows an **Allow** button. Clicking it opens the Windows
permission prompt, only for the time it takes to replace the files; the app itself never runs with these rights. As the exe is not
signed, Windows says "Unknown publisher". The old exe (`….ancien`) goes away when the PC restarts. To avoid the prompt altogether,
put the app in a folder of your own (Desktop, Documents, etc.).

**Name of the exe**: the exe you download carries its version, e.g. `STARPIT-telemetrie-v1.0.2.exe`. At each automatic
update the number follows the new version: a shortcut to the old name has to be redone, and Windows may ask again for firewall
permission for sharing. To avoid this, rename the exe without a number (e.g. `STARPIT.exe`): the app then keeps its name.

**The version being tested, with nothing to install:** the
[Actions](https://github.com/akulafr/cockpit-telemetrie/actions/workflows/construire-windows.yml) tab, latest successful run
of "Construire l'app Windows", artifact `STARPIT-telemetrie-v…` (a zip with the exe and the licenses, kept for 90 days).
You need to be signed in to GitHub to download it.

**Build it on your PC:** double-click `CONSTRUIRE.bat`. The script (in French) installs what is missing
(Visual Studio C++ tools, Rust, Node.js, protoc), then builds. The first time, allow 20 to 40 minutes
and several GB because of the Visual Studio tools. At the end, `STARPIT-telemetrie-v….exe` appears at the root
of the folder.

Windows SmartScreen may warn that the exe is not signed: "More info" > "Run anyway".

## 3. Using the app

- The first time you connect, paste the passphrase. With "Remember", the app then reconnects by itself,
  and retries every 3 s until the game is running.
- **Half screen:** place the window with `Win + ←` or `Win + →`. The app remembers its size and position.
- **Map size**: drag the handle between the panels and the map, with the mouse or a finger. The panels adapt to the space left
  and the size is remembered. Double-click the handle (or the AUTO button) to go back to the automatic size.
- **Auto zoom** (AUTO button): the interface chooses the number of columns and the size to fill the window
  without scrolling. `Ctrl + wheel` or `Ctrl +` / `Ctrl −` to adjust by hand, `Ctrl 0` to go back to auto.
- **Auto** (on by default): on foot, Ship is hidden; it comes back when you board a ship
  (the game only sends the vehicle you control: as a passenger, it may stay hidden). Dotted = hidden automatically.
- **Ground vehicles** (rovers, tanks): the vehicle is recognized from its seat and its silhouette and name are shown under Character,
  without the exact variant (“Anvil HM6” for Ballista, Centurion, Spartan and Auxilia).
  For speed, hull and the rest, see [Ground vehicles](#ground-vehicles).
- **Ship / Nav / Char / Map**: hide or show a panel by hand (takes priority over Auto). The map takes the freed space.
- **Language**: English or French. The app follows the Windows language (the phone's language on the shared page): French if it is
  French, English otherwise. The **Options** menu (gear) switches language, and the choice is remembered separately on each device.
  Location names and texts sent by the game (missions, seats) stay in the game's language.
- **Demo mode** (connection screen): fictional data, to see the interface without the game.
- Another port, or another PC without using [sharing](#on-a-second-pc) (advanced): `STARPIT-telemetrie-v1.0.2.exe --endpoint 192.168.1.20:2942`. For another PC, first enable
  **Local Services Access > External** in the game. The connection is not encrypted: keep it to your local network.

## Sharing to a phone or tablet (local network)

The first time it connects to the game, the app offers to turn on sharing. Nothing is shared without your consent, and your choice is remembered.
To change it: click **Share** in the top bar, then "Share on the local network".

<img src="docs/captures/en/partage.png" alt="Sharing window" width="420">

- The app shows a **QR code**: scan it with your phone and the page opens directly, already authorized.
  Otherwise, open the address shown (e.g. `http://192.168.1.20:8420`) and type the **6-digit access code**.
- On iPhone: Share > "Add to Home Screen" to use it full screen like an app.
- The first time you share, Windows asks you to allow the app through the firewall: tick **Private networks**.
- If the QR code does not respond, click another address in the list (VPN or virtual network adapter).
- After 8 wrong codes, a device is blocked for one minute.
- **New** changes the code: devices already connected will have to enter the new one.
- Read-only: the shared page cannot send anything to the game. The PC must keep the app open.
- The page is not encrypted: the code only stops other devices on the network from reading it.

### On a second PC

The app on another PC finds the gaming PC by itself. Both PCs need the app and must be on the same network.

1. **On the gaming PC**, open the app, click **Share** and tick "Share on the local network". If Windows asks, allow the app
   on **private networks**. Keep the app open: the window shows the **6-digit access code**.
2. **On the other PC**, open the app. After a few seconds, the connection screen shows "Gaming PC found" and the PC's name: click it.
   No need to fill in the address and passphrase below it, they are for connecting directly to the game.
3. **Type the 6-digit code**, then **OK**. The dashboard appears.

<table><tr>
<td><img src="docs/captures/en/pc-trouve.png" alt="Connection screen with the gaming PC found" width="380"></td>
<td><img src="docs/captures/en/code-pc.png" alt="Entering the access code" width="380"></td>
</tr><tr>
<td align="center">Step 2: the gaming PC is found</td><td align="center">Step 3: the code</td>
</tr></table>

**Reconnecting:** on later launches, the second PC reconnects by itself (if "Remember" is ticked), even if the gaming PC's address has changed.
If the code was changed with **New**, it asks for the code again.

**The gaming PC does not show up?**
- Check that the app is open there, with sharing on, and that both PCs are on the same network.
- A firewall, a VPN or a guest Wi-Fi can block the search (UDP port 8420). Click "Not showing up? Enter its address" and
  type the one shown under **Share**, for example `192.168.1.20:8420`.

**Good to know:**
- Nothing to set in the game, and no passphrase to copy to the second PC.
- While sharing is on, the gaming PC gives its Windows name to devices on the network that look for it, never the code or the telemetry.
  With sharing off, it does not answer.

**Please note:** the SDK license asks you to keep telemetry on the player's device and its local
peripherals, unless the documentation expressly provides for a transfer. This relay is not a mode
described in the documentation: it is off by default, and turning it on is your decision.

Relay API (for future use): `GET /api/v1/info` and `GET /api/v1/frame`, with the
`x-code` header. Every route under `/api/v1` goes through the same code check. `info` reports `"actions": false`:
no action is possible over the network.

## Your data

Everything stays on your PC. Settings, passphrase (if "Remember" is ticked) and sharing code are stored
in plain text in the app's Windows profile. The only Internet connections, all to GitHub, are the map data and the
update check at launch (which can be turned off). The app sends nothing about you; like any website, GitHub sees your IP address.

For blueprints and the destination selected on the map, the app reads `Game.log`, the log the game writes in its folder. Read-only, on this PC:
only these names are kept or shown, nothing is sent. CIG has not said whether this is allowed; it will be removed if needed.

## License

This project uses the Star Citizen SDK, under the *Star Citizen Developer Terms* license (see `LICENSE`):
the license texts are also in the app (connection screen > "Licenses and notices");
free and non-commercial use only, to be presented as unofficial. The SDK crates (`crates/`)
are unchanged, except for the added `crates/sc-telemetry-mock/examples/serve_demo.rs` (fake test server).
The app (`app/`) comes from the Telemetry Viewer: the Rust side is modified (actions limited to a closed list, on the player's click, position read on click, messages in French and English,
window memory, local network relay), and the interface is entirely new.

## For developers

Updating after a game patch, building, publishing, translations and testing without the game are described in the
[French README](README.md#mettre-à-jour-après-un-patch-du-jeu).
