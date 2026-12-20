# Cockpit télémétrie

Tableau de bord Windows qui affiche en direct les infos de ton vaisseau et de ton personnage dans Star Citizen.
Il lit le service de télémétrie local du jeu, sur ton PC, et peut aussi s'afficher sur un téléphone ou une
tablette du même réseau.

![Vue complète](docs/captures/bureau.png)

<sub>Captures en mode démo : données fictives.</sub>

**Outil non officiel, non affilié à Cloud Imperium Games.** Il est basé sur le Telemetry Viewer du
Star Citizen SDK 5.0.4. **Lecture seule** : les commandes qui envoient des actions au jeu ont été retirées
du programme, il ne peut rien déclencher.

## Ce qui s'affiche

| Panneau | Contenu |
|---|---|
| Vol | Vitesse, cap (boussole), altitude, altitude radar, vitesse verticale, G, densité atmo, train, hydrogène, carburant quantique, boost, mode maître |
| Vaisseau | Nom, constructeur, coque, boucliers (avec les faces), 10 voyants d'alerte, énergie des systèmes, IFCS, lumières, portes |
| Navigation | Position (système › planète › lieu), zone d'armistice, juridiction, saut quantique (destination, temps, distance, progression, spool, calibration), mission suivie |
| Personnage | Nom, CrimeStat, solde aUEC, santé, oxygène, faim, soif, température, rythme cardiaque, gravité, pression, environnement |

<table><tr>
<td><img src="docs/captures/demi-ecran.png" alt="Demi-écran" width="420"></td>
<td><img src="docs/captures/telephone.png" alt="Téléphone" width="230"></td>
<td><img src="docs/captures/boucliers.png" alt="Boucliers par face" width="260"></td>
</tr><tr>
<td align="center">Demi-écran (zoom auto)</td><td align="center">Téléphone (partage)</td><td align="center">Boucliers par face</td>
</tr></table>

**Pas de radar, de carte stellaire ni de route :** le jeu n'envoie pas ces données dans cette version de l'API.

## 1. Activer la télémétrie dans le jeu

**Facultatif.** L'app ne modifie `user.cfg` que si tu le lui demandes : la détection se contente de lire, et rien n'est écrit tant que tu n'as pas cliqué sur **Appliquer**. Tu peux aussi tout faire à la main (plus bas).

**Le plus simple :** dans l'app, bouton **Jeu** (ou « Configurer le jeu automatiquement… » à la connexion).
L'app cherche le dossier du jeu (celui qui contient `Data.p4k`, par exemple `…\StarCitizen\LIVE`), ou tu le
choisis avec **Parcourir…**, puis **Appliquer** écrit les réglages dans `user.cfg` :

- `server.game.telemetry.enabled = 1` (télémétrie activée) ;
- en option, une **phrase de passe fixée par l'app** (`server.game.telemetry.passphrase`) : l'app la connaît
  et se connecte seule, sans copier-coller. Si une phrase est déjà dans `user.cfg`, elle est gardée ;
- en option, les statistiques FPS et ping (`server.game.telemetry.debug.displayinfo = 1`).

Seules ces lignes sont modifiées, et une copie `user.cfg.bak` est faite avant chaque modification. Le jeu lit
`user.cfg` à son lancement : relance-le s'il tourne déjà. Si Windows refuse l'écriture (jeu installé dans
`Program Files`), lance l'app une fois avec « Exécuter en tant qu'administrateur » pour appliquer.

**À la main :** ajoute ces lignes dans le fichier `user.cfg` du dossier d'installation du jeu (crée-le s'il n'existe pas) :

```
server.game.telemetry.enabled = 1
```

Pour voir les FPS et le ping dans la barre du haut, ajoute aussi `server.game.telemetry.debug.displayinfo = 1`.

Lance le jeu, puis copie la phrase de passe dans **Options > Comms, FOIP, VR & Head Tracking**
(bouton « Game Telemetry Passphrase »). Garde-la pour toi : elle donne accès à tes données.

## 2. Obtenir l'exe

**Le plus simple :** page **Releases** du dépôt (colonne de droite sur GitHub), dernière version,
fichier `Cockpit-telemetrie.exe`. Ce seul fichier suffit.

Pour compiler toi-même, au choix :

**A. Sur ton PC :** double-clique sur `CONSTRUIRE.bat`. Le script installe ce qui manque
(outils C++ de Visual Studio, Rust, Node.js, protoc), puis compile. La première fois, compte 20 à 40 min
et plusieurs Go à cause des outils Visual Studio. À la fin, `Cockpit-telemetrie.exe` apparaît à la racine
du dossier. Ce seul fichier suffit, tu peux le copier où tu veux. Il utilise WebView2, déjà présent dans Windows 11.

**B. Sur GitHub, sans rien installer :** chaque envoi sur la branche `main` compile l'exe automatiquement
(environ 11 min). Pour une nouvelle version : **Releases** > **Draft a new release**, crée un tag (ex. `v1.2.0`)
et publie ; l'exe y est joint automatiquement une dizaine de minutes plus tard. Onglet **Actions** > dernière exécution de « Construire l'app Windows » > artefact
`Cockpit-telemetrie` (un zip qui contient l'exe, gardé 90 jours). Pour relancer sans modification :
**Run workflow**.

Windows SmartScreen peut avertir que l'exe n'est pas signé : « Informations complémentaires » >
« Exécuter quand même ».

## 3. Utilisation

- Au premier lancement, colle la phrase de passe. Avec « Se souvenir », l'app se reconnecte seule ensuite,
  et réessaie toutes les 3 s tant que le jeu n'est pas lancé.
- **Demi-écran :** place la fenêtre avec `Win + ←` ou `Win + →`. L'app retient sa taille et sa position.
- **Zoom auto** (bouton AUTO) : l'interface choisit le nombre de colonnes et la taille pour remplir la fenêtre
  sans défilement. `Ctrl + molette` ou `Ctrl +` / `Ctrl −` pour régler à la main, `Ctrl 0` pour revenir en auto.
- **Auto** (activé par défaut) : à pied, Vol et Vaisseau se masquent ; ils reviennent quand tu montes à bord
  (Vaisseau dès que tu es dans un véhicule, Vol quand tu es aux commandes). En pointillés = masqué automatiquement.
- **Vol / Vaisseau / Nav / Perso** : masquer ou afficher un panneau à la main (prioritaire sur Auto). Pratique en demi-écran 1080p,
  où les quatre panneaux ne tiennent pas sans défiler.
- **Mode démo** (écran de connexion) : données fictives, pour voir l'interface sans le jeu.
- Autre port ou autre PC : `Cockpit-telemetrie.exe --endpoint 192.168.1.20:2942`. Pour un autre PC, active d'abord
  **Local Services Access > External** dans le jeu. La connexion n'est pas chiffrée : à réserver à ton réseau local.

## Partage sur téléphone / tablette (réseau local)

Bouton **Partage** dans la barre du haut, puis coche « Partager sur le réseau local ».

<img src="docs/captures/partage.png" alt="Fenêtre de partage" width="420">

- L'app affiche un **QR code** : scanne-le avec le téléphone, la page s'ouvre directement, déjà autorisée.
  Sinon, ouvre l'adresse affichée (ex. `http://192.168.1.20:8420`) et tape le **code d'accès à 6 chiffres**.
- Sur iPhone : Partager > « Sur l'écran d'accueil » pour l'avoir en plein écran comme une app.
- Au premier partage, Windows demande d'autoriser l'app dans le pare-feu : coche **Réseaux privés**.
- **Nouveau** change le code : les appareils déjà connectés devront saisir le nouveau.
- Lecture seule : la page ne peut rien envoyer au jeu. Le PC doit garder l'app ouverte.
- La page n'est pas chiffrée : le code empêche seulement les autres appareils du réseau de la lire.

**À savoir :** la licence du SDK demande de garder la télémétrie sur l'appareil du joueur et ses
périphériques locaux, sauf transfert expressément prévu par la documentation. Ce relais n'est pas un mode
prévu par la documentation : il est désactivé par défaut, et c'est à toi de décider de l'activer.

API du relais (pour une évolution future) : `GET /api/v1/info` et `GET /api/v1/frame`, avec l'en-tête
`x-code`. Toute route sous `/api/v1` passe par la même vérification du code. `info` annonce `"actions": false` :
aucune action n'est disponible à ce jour.

## Licence

Ce projet reprend le Star Citizen SDK, sous la licence *Star Citizen Developer Terms* (voir `LICENSE`) :
usage gratuit et non commercial uniquement, à présenter comme non officiel. Les crates du SDK (`crates/`)
sont inchangées, sauf l'ajout de `crates/sc-telemetry-mock/examples/serve_demo.rs` (faux serveur de test).
L'app (`app/`) vient du Telemetry Viewer : le côté Rust est modifié (actions retirées, messages en français,
mémoire de la fenêtre, relais réseau local), et l'interface est entièrement nouvelle.

## Mettre à jour après un patch du jeu

L'API peut changer d'une version du jeu à l'autre. Si l'app ne reçoit plus de données après un patch,
télécharge le SDK correspondant (https://github.com/cig-oss/starcitizen-sdk/releases), remplace
le dossier `crates/` par le sien, puis reconstruis.

## Tester sans le jeu (développeurs)

```
cargo run -p sc-telemetry-mock --example serve_demo     # affiche MOCK_ADDR=127.0.0.1:xxxxx
Cockpit-telemetrie.exe --endpoint 127.0.0.1:xxxxx        # phrase de passe : demo-pass
```
