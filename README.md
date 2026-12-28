# STARPIT télémétrie

**Français** · [English](README.en.md)

Tableau de bord Windows qui affiche en direct les infos de ton vaisseau et de ton personnage dans Star Citizen.
Un clic sur ses voyants commande le vaisseau, si tu l'autorises dans le jeu. L'app lit le service de télémétrie local du jeu, sur ton PC, et peut aussi s'afficher sur un téléphone ou une
tablette du même réseau. Gratuit et non commercial.

![Vue complète](docs/captures/bureau.png)

<sub>Captures faites avec des données fictives, sans le jeu.</sub>

**Outil non officiel, non affilié à Cloud Imperium Games.** Il est basé sur le Telemetry Viewer du
Star Citizen SDK 5.0.4. L'app n'agit sur le jeu que sur ton clic, avec
des commandes prévues par ce service. Elle ne déclenche jamais rien toute seule.

> This project is unofficial and independent. It is neither endorsed nor supported by Roberts Space Industries
> or Cloud Imperium Games.

## Démarrage rapide

1. **Télécharge l'app** : le zip de la dernière [Release](https://github.com/akulafr/cockpit-telemetrie/releases/latest), extrais-le, lance l'exe.
   Détails : [Obtenir l'exe](#2-obtenir-lexe).
2. **Relie l'app au jeu** : clique sur « Configurer le jeu automatiquement… », vérifie le dossier du jeu, puis **Appliquer**. Relance le jeu s'il tournait déjà.
   Dans le jeu, copie la phrase de passe (**Options > Comms, FOIP, VR & Head Tracking**) et colle-la dans l'app. Détails, et méthode à la main : [Activer la télémétrie dans le jeu](#1-activer-la-télémétrie-dans-le-jeu).
3. **Pour l'afficher ailleurs** (facultatif), active **Partage** dans l'app du PC de jeu, puis :
   - téléphone ou tablette : scanne le QR code. Voir [Partage sur téléphone / tablette](#partage-sur-téléphone--tablette-réseau-local) ;
   - autre PC : ouvre l'app dessus, clique sur « PC de jeu trouvé » et tape le code. Voir [Sur un second PC](#sur-un-second-pc).

4. **Pour commander le vaisseau en cliquant** (facultatif), active « Game Telemetry Actions » dans le jeu. Voir [Commander le vaisseau](#commander-le-vaisseau).

Pour voir l'interface sans le jeu : **Mode démo**, sur l'écran de connexion.

## Ce qui s'affiche

| Panneau | Contenu |
|---|---|
| Vaisseau | Vol (affiché aux commandes) : vitesse (calculée, avec « ≈ », pendant un voyage quantique), cap (boussole), altitude, altitude radar, vitesse verticale, G, densité atmo, train, hydrogène, carburant quantique, boost, mode maître, IFCS. État : nom, constructeur, coque, boucliers par face autour de la silhouette du vaisseau, énergie des systèmes (allumé, éteint, en orange ou rouge en cas de problème ; pour les armes et les boucliers, un problème mineur est ignoré si coque et boucliers sont à 100 % et toutes les armes prêtes), lumières, portes, ailes ou bras ouverts ou fermés. Énergie, lumières et IFCS sont des icônes : leur nom et leur état s'affichent au survol, ou au toucher sur téléphone |
| Navigation | Position (système › planète › lieu), zone d'armistice, juridiction, saut quantique (destination, temps, distance, progression, spool, calibration), mission suivie |
| Personnage | Nom, CrimeStat, solde aUEC, santé, oxygène, faim, soif, température, rythme cardiaque, gravité, pression, radiations, atmosphère, gain de la session (dépenses comprises, tant que l'app est ouverte), siège. Aux commandes d'un vaisseau, réduit à la température, la faim et la soif |
| Armes | Affiché aux commandes : armes prêtes au tir, nom et état de chaque arme, leurres et brouillage |
| Carte | Stanton, Pyro et Nyx, avec ta position approximative et ta trajectoire quantique |

<table><tr>
<td><img src="docs/captures/demi-ecran.png" alt="Demi-écran" width="420"></td>
<td><img src="docs/captures/telephone.png" alt="Téléphone" width="230"></td>
<td><img src="docs/captures/boucliers.png" alt="Boucliers par face" width="260"></td>
</tr><tr>
<td align="center">Demi-écran (zoom auto)</td><td align="center">Téléphone (partage)</td><td align="center">Boucliers par face</td>
</tr></table>

**Couleurs :** le menu **Options** (engrenage) propose une apparence, sombre ou claire (contraste élevé ; la carte reste sombre), et cinq couleurs pour chacune : bleu, rouge, violet, jaune et vert. Les alertes sont en rouge, ou en bleu avec la couleur rouge.
Le fond de la carte se choisit à part, pour chaque système (Stanton, Pyro, Nyx). Les choix sont gardés sur chaque appareil.

<img src="docs/captures/theme-clair.png" alt="Thème clair" width="420">

### Commander le vaisseau

<img src="docs/captures/commandes.png" alt="Voyants cliquables et boutons des portes" width="520">

Dans l'app du PC de jeu, un clic sur un voyant agit dans le jeu : lumières, armes, moteurs, boucliers, centrale, moteur quantique,
train, VTOL, mode SCM / NAV et aides au pilotage (IFCS). À droite des portes, un bouton ouvre et ferme les portes, et un autre
verrouille ou déverrouille les ports d'armes. Le jeu ne donne pas leur état : le vert (verrouillés) et le rouge (déverrouillés) sont
estimés d'après ton dernier clic, et faux si tu les changes au joystick ou à bord. Une bulle dit ce que fera le clic.

- **À activer dans le jeu** : Options > Comms, « Game Telemetry Actions », ou la case « Autoriser les commandes » dans la
  [configuration du jeu](#1-activer-la-télémétrie-dans-le-jeu) de l'app.
- **Centrale** : un clic coupe ou rallume **tout le vaisseau**, même en vol. Le jeu n'a pas de commande pour la centrale seule.
- **Moteur quantique** : un clic l'engage ou le désengage. Le saut se lance toujours avec la touche du jeu.
- **Pour ne plus rien commander** : menu **Options**, décoche « Rendre les voyants cliquables ».
- Rien ne part si les données du jeu sont en retard ou si l'état est inconnu, et l'app ne renvoie jamais une commande d'elle-même.
- Le téléphone et le second PC restent en lecture seule.

**Confirmé en jeu :** les lumières et le VTOL. Les autres commandes n'ont pas encore été toutes confirmées en jeu.

**Destination avant le saut :** le jeu n'envoie son nom qu'une fois le saut lancé. En attendant, l'app affiche « Choisie sur la carte : … » quand elle connaît le nom du dernier lieu
choisi sur la carte du jeu : planètes, lunes, et lieux au sol déjà approchés depuis le lancement du jeu. Une cible prise directement dans le viseur n'est pas détectée.

**Alertes :** un cadre passe en rouge quand quelque chose manque : carburant, boucliers, faim ou soif. Une coque basse met en rouge sa barre et la silhouette.
Les seuils se règlent dans **Options**, tout comme l'unité des grandes distances : gigamètres (Gm, par défaut, comme dans le jeu) ou kilomètres (« 45,2 M km » pour 45,2 millions de km).

**Journal de session** (bouton à gauche de l'engrenage) : gains, dépenses, sauts quantiques, lieux, vaisseaux, morts et CrimeStat, avec le bilan de la session.
L'app le construit pendant qu'elle est ouverte, même fenêtre réduite, et garde les dernières sessions sur l'appareil. Le jeu n'indique pas la raison d'un gain ou d'une dépense.
Sur le PC de jeu, il note aussi les **blueprints reçus** (jeu en anglais).
Sur un téléphone, il s'arrête quand l'écran est verrouillé.

**Détail du serveur** : clique sur les FPS en haut (sur le ping, en petite fenêtre ou sur téléphone) pour voir les performances du serveur, le ping et les paquets perdus.
Il faut l'option « statistiques FPS et ping » (voir [ci-dessous](#1-activer-la-télémétrie-dans-le-jeu)).

<img src="docs/captures/journal.png" alt="Journal de session" width="480">

### Carte des systèmes

![Carte de Stanton avec un saut quantique en cours](docs/captures/carte.png)

Vue de dessus de Stanton, Pyro et Nyx : étoile, planètes, lunes, villes, stations, points de saut,
et lieux au sol au zoom. La carte suit ta position et bascule toute seule sur le système où tu es.

- **Ta position est approximative** : la télémétrie ne donne que des noms de lieux. L'app te place sur le lieu
  reconnu (station ou ville : précis ; planète ou lune : sur l'astre, marqué « ≈ »).
- **En saut quantique**, la trajectoire est tracée du lieu de départ à la destination, et ta position est estimée
  grâce à la distance restante. Si le départ est inconnu, un cercle montre les positions possibles.
- **À pied ou en véhicule au sol**, la vue se rapproche de l'astre et une mini-carte « Alentours » montre les 5 lieux au sol les plus proches
  (direction et distance). Ce n'est pas un plan de l'intérieur : le jeu n'envoie pas sa minimap.
- **Zoom** : molette, boutons **+ / −**, touches + et −, double-clic, ou pincement. Planètes et lunes sont à l'échelle
  dès qu'on s'approche.
- **Lieux au sol** : zoome sur une planète ou une lune. Le menu **Lieux ▾** choisit ce qui s'affiche :
  - **Avant-postes** : avant-postes, refuges, mines, fermes (affichés par défaut).
  - **Installations et sites cachés** : installations Onyx, bunkers, avant-postes abandonnés de Pyro, 25 halls de guilde
    de Nyx I (affichés par défaut).
  - **Épaves et circuits** : Stanton seulement, d'après un relevé de joueurs de **mai 2022 (3.17)**, non vérifié
    depuis. Masqués par défaut : certains ont pu bouger ou disparaître.
  - **Nyx I** (5.0) : 99 zones, affichées avec les avant-postes, et 874 autres sites (mines, campements, labos…) qui
    apparaissent en zoomant fort sur une zone. Un deuxième clic sur la planète descend à sa surface.
- **Aspect des planètes et des lunes** : les textures sont calculées par l'app, avec des couleurs inspirées du jeu et un
  relief inventé. Une côte ou un cratère dessiné sur la carte ne correspond à rien en jeu.
- **Dans l'espace profond**, seul le système est connu : la carte l'indique et ne te place pas au hasard.
- **Se déplacer** : fais glisser la carte. Un clic sur un lieu affiche sa fiche (distance à l'étoile et distance de toi) ;
  sur une planète ou une lune, la vue s'en rapproche aussi.
- **Hors du cadre** : une flèche « TOI » au bord de la carte indique ta direction et la distance ; un clic dessus te recentre.
- **Boutons** : **Suivre** recentre sur toi, **Système** montre tout le système, **Lieux ▾** filtre les lieux au sol,
  **⛶** met la carte sur toute la fenêtre.
- **Ta position exacte dans l'espace** : tape `/showlocation` dans le chat du jeu, puis clique sur **⌖ Ma position** (app du PC de jeu).
  La carte marque ta position, et la fiche d'un lieu donne la distance et la différence de hauteur. L'app ne lit le presse-papiers qu'à ce clic
  et ne garde que ces coordonnées. La position ne suit pas le vaisseau : recommence pour la mettre à jour. Les distances vers les lieux au sol
  ne sont pas calculées. Vérifié avec une position réelle dans Nyx, et avec
  celle publiée par Quantum pour Pyro. Pas encore vérifié dans Stanton.
- **Points et cap à suivre** : **Points ▾** enregistre ta position sous le nom de ton choix, sur cet appareil. Choisis un point, ou **Y aller** sur la
  fiche d'un lieu au sol : la carte affiche le cap à suivre, la distance et de combien tourner, et la boussole du vaisseau porte un repère vert.
  Il faut que ta position soit connue sur le même astre. Après un vol découplé, un avertissement signale que le cap peut être faux.
  Rien n'est envoyé au jeu. Pas encore vérifié en jeu.
- **Données** : positions extraites des fichiers du jeu par la communauté
  ([scunpacked-data](https://github.com/StarCitizenWiki/scunpacked-data), Star Citizen Wiki). Elles ne sont
  **pas incluses** dans ce dépôt : l'app les télécharge au premier affichage de la carte, puis les garde en cache
  (fonctionne hors ligne ensuite, mise à jour automatique chaque semaine ou avec ↻).
  Les lieux de Nyx I viennent de [Quantum](https://github.com/Sammmy1036/Quantum) (Sammmy1036), qui les a relevés dans les
  fichiers du jeu ; ils sont téléchargés de la même façon et restent la propriété de Cloud Imperium Games.
  Les épaves et circuits viennent de
  [Star-Citizen-Navigation](https://github.com/Valalol/Star-Citizen-Navigation) (Valalol, licence MIT) et sont inclus dans l'app.
  Les noms des armes (équipements de la 4.10.3) viennent aussi de scunpacked-data, sont inclus dans l'app et restent la
  propriété de Cloud Imperium Games.

![À pied sur Daymar, avec les lieux au sol, le menu Lieux et les alentours](docs/captures/lieux.png)

<sub>À pied sur Daymar, avec les lieux au sol affichés. Position du joueur fictive.</sub>

**Pas de radar ni de route planifiée :** le jeu n'envoie pas ces données dans cette version de l'API. La carte ci-dessus est construite à part,
à partir des positions des lieux.

### Véhicules terrestres

**Rovers : pas encore de télémétrie de conduite.** Au volant, le jeu n'envoie que ton siège, ton rôle et,
selon le véhicule, le mode et les armes. Il ne transmet ni vitesse, ni cap, ni coque, ni énergie, ni boucliers : l'app ne peut
donc pas les afficher. Constaté en jeu le 24 décembre 2026 avec l'Auxilia et le Greycat MDC.
Le SDK prévoit ces données, elles pourraient donc arriver avec une mise à jour du jeu : l'app les afficherait alors dans un panneau Véhicule.

**Motos volantes :** la Drake Dragonfly, elle, envoie son état (relevé en jeu le même jour). L'app affiche vitesse, coque, énergie, armes et environnement (oxygène, atmosphère, température, pression, radiations).
Les autres motos volantes n'ont pas été testées.

## 1. Activer la télémétrie dans le jeu

**Facultatif.** L'app ne modifie `user.cfg` que si tu le lui demandes : la détection se contente de lire, et rien n'est écrit tant que tu n'as pas cliqué sur **Appliquer**. Tu peux aussi tout faire à la main (plus bas).

**Le plus simple :** dans l'app, menu **Options** (engrenage), puis **Configurer le jeu…** (ou « Configurer le jeu automatiquement… » à la connexion).
L'app cherche le dossier du jeu (celui qui contient `Data.p4k`, par exemple `…\StarCitizen\LIVE`), ou tu le
choisis avec **Parcourir…**, puis **Appliquer** écrit les réglages dans `user.cfg` :

<img src="docs/captures/reglage-jeu.png" alt="Fenêtre de configuration du jeu" width="480">

- `server.game.telemetry.enabled = 1` (télémétrie activée) ;
- en option, les statistiques FPS et ping (`server.game.telemetry.debug.displayinfo = 1`).

Seules ces lignes sont modifiées, et l'original est copié dans `user.cfg.bak` à la première modification. Le jeu lit
`user.cfg` à son lancement : relance-le s'il tourne déjà. Si Windows refuse l'écriture (jeu installé dans
`Program Files`), lance l'app une fois avec « Exécuter en tant qu'administrateur » pour appliquer.

**À la main :** ajoute ces lignes dans le fichier `user.cfg` du dossier d'installation du jeu (crée-le s'il n'existe pas) :

```
server.game.telemetry.enabled = 1
```

Pour voir les FPS et le ping dans la barre du haut, ajoute aussi `server.game.telemetry.debug.displayinfo = 1`.

**Dans tous les cas**, lance ensuite le jeu et copie la phrase de passe dans **Options > Comms, FOIP, VR & Head Tracking**
(bouton « Game Telemetry Passphrase »), puis colle-la dans l'écran de connexion de l'app. L'app ne la crée pas et ne la lit pas dans `user.cfg`. Garde-la pour toi : elle donne accès à tes données.

## 2. Obtenir l'exe

**Le plus simple :** page [Releases](https://github.com/akulafr/cockpit-telemetrie/releases), dernière version.
Télécharge le zip `STARPIT-telemetrie-v…` (ex. `STARPIT-telemetrie-v1.0.2.zip`) et
extrais-le : il contient l'exe et les textes de licence. L'exe fonctionne seul, sans installation. Il utilise WebView2, déjà présent dans Windows 11.

**Mises à jour automatiques** : à chaque lancement, l'app regarde s'il existe une Release plus
récente. Si oui, elle télécharge le zip, vérifie son empreinte, remplace l'exe et les textes de licence dans son dossier,
puis redémarre toute seule. Si tu as déjà commencé à t'en servir, elle te propose de redémarrer au lieu de le faire d'office.
Le titre de la fenêtre indique la version en cours (ex. « STARPIT télémétrie v1.0.2 »).
Hors ligne, ou si GitHub ne répond pas, elle se lance normalement et réessaie la fois suivante.
Pour désactiver : écran de connexion, décoche « Mettre l'app à jour automatiquement au lancement ».

**App dans un dossier protégé** (`Program Files`, par exemple) : l'app affiche un bouton **Autoriser**. Un clic ouvre la demande
d'autorisation de Windows, le temps de remplacer les fichiers ; l'app elle-même ne tourne jamais avec ces droits. L'exe n'étant pas
signé, Windows indique « Éditeur inconnu ». L'ancien exe (`….ancien`) disparaît au redémarrage du PC. Pour ne rien avoir à autoriser,
place l'app dans un dossier à toi (Bureau, Documents, etc.).

**Nom de l'exe** : l'exe téléchargé porte sa version, ex. `STARPIT-telemetrie-v1.0.2.exe`. À chaque mise à jour
automatique, le numéro suit la nouvelle version : un raccourci vers l'ancien nom est à refaire, et Windows peut redemander l'autorisation
du pare-feu pour le partage. Pour l'éviter, renomme l'exe sans numéro (ex. `STARPIT.exe`) : l'app ne change alors plus son nom.

**La version en cours de test, sans rien installer :** onglet
[Actions](https://github.com/akulafr/cockpit-telemetrie/actions/workflows/construire-windows.yml), dernière exécution
réussie de « Construire l'app Windows », artefact `STARPIT-telemetrie-v…` (un zip qui contient l'exe et les licences, gardé 90 jours).
Il faut être connecté à GitHub pour le télécharger.

**Compiler sur ton PC :** double-clique sur `CONSTRUIRE.bat`. Le script installe ce qui manque
(outils C++ de Visual Studio, Rust, Node.js, protoc), puis compile. La première fois, compte 20 à 40 min
et plusieurs Go à cause des outils Visual Studio. À la fin, `STARPIT-telemetrie-v….exe` apparaît à la racine
du dossier.

Windows SmartScreen peut avertir que l'exe n'est pas signé : « Informations complémentaires » >
« Exécuter quand même ».

## 3. Utilisation

- À la première connexion, colle la phrase de passe. Avec « Se souvenir », l'app se reconnecte seule ensuite,
  et réessaie toutes les 3 s tant que le jeu n'est pas lancé.
- **Demi-écran :** place la fenêtre avec `Win + ←` ou `Win + →`. L'app retient sa taille et sa position.
- **Taille de la carte** : glisse la poignée entre les panneaux et la carte, à la souris ou au doigt. Les panneaux s'adaptent à la place
  restante et la taille est mémorisée. Double-clic sur la poignée (ou bouton AUTO) pour revenir à la taille automatique.
- **Zoom auto** (bouton AUTO) : l'interface choisit le nombre de colonnes et la taille pour remplir la fenêtre
  sans défilement. `Ctrl + molette` ou `Ctrl +` / `Ctrl −` pour régler à la main, `Ctrl 0` pour revenir en auto.
- **Auto** (activé par défaut) : à pied, Vaisseau se masque ; il revient quand tu montes à bord
  (le jeu n'envoie que le véhicule que tu contrôles : comme passager, il peut rester masqué). En pointillés = masqué automatiquement.
- **Véhicules au sol** (rovers, chars) : le véhicule est reconnu à son siège et sa silhouette et son nom s'affichent dans Personnage,
  sans la variante exacte (« Anvil HM6 » pour Ballista, Centurion, Spartan et Auxilia).
  Pour la vitesse, la coque et le reste, voir [Véhicules terrestres](#véhicules-terrestres).
- **Vaisseau / Nav / Perso / Carte** : masquer ou afficher un panneau à la main (prioritaire sur Auto). La carte prend la place libérée.
- **Langue** : français ou anglais. L'app suit la langue de Windows (celle du téléphone sur la page partagée) : français si elle est en
  français, anglais sinon. Le menu **Options** (engrenage) change de langue et le choix est mémorisé, séparément sur chaque appareil.
  Les noms de lieux et les textes envoyés par le jeu (missions, sièges) restent dans la langue du jeu.
- **Mode démo** (écran de connexion) : données fictives, pour voir l'interface sans le jeu.
- Autre port, ou autre PC sans passer par le [partage](#sur-un-second-pc) (avancé) : `STARPIT-telemetrie-v1.0.2.exe --endpoint 192.168.1.20:2942`. Pour un autre PC, active d'abord
  **Local Services Access > External** dans le jeu. La connexion n'est pas chiffrée : à réserver à ton réseau local.

## Partage sur téléphone / tablette (réseau local)

À la première connexion au jeu, l'app propose d'activer le partage. Rien n'est partagé sans ton accord, et ton choix est retenu.
Pour le changer : bouton **Partage** dans la barre du haut, puis « Partager sur le réseau local ».

<img src="docs/captures/partage.png" alt="Fenêtre de partage" width="420">

- L'app affiche un **QR code** : scanne-le avec le téléphone, la page s'ouvre directement, déjà autorisée.
  Sinon, ouvre l'adresse affichée (ex. `http://192.168.1.20:8420`) et tape le **code d'accès à 6 chiffres**.
- Sur iPhone : Partager > « Sur l'écran d'accueil » pour l'avoir en plein écran comme une app.
- Au premier partage, Windows demande d'autoriser l'app dans le pare-feu : coche **Réseaux privés**.
- Si le QR code ne répond pas, clique sur une autre adresse de la liste (VPN ou carte réseau virtuelle).
- Après 8 codes faux, un appareil est bloqué une minute.
- **Nouveau** change le code : les appareils déjà connectés devront saisir le nouveau.
- Lecture seule : la page partagée ne peut rien envoyer au jeu. Le PC doit garder l'app ouverte.
- La page n'est pas chiffrée : le code empêche seulement les autres appareils du réseau de la lire.

### Sur un second PC

L'app d'un autre PC trouve toute seule celle du PC de jeu. Il faut l'app sur les deux PC, reliés au même réseau.

1. **Sur le PC de jeu**, ouvre l'app, clique sur **Partage** et coche « Partager sur le réseau local ». Si Windows le demande, autorise l'app
   sur les **réseaux privés**. Laisse l'app ouverte : la fenêtre affiche le **code d'accès à 6 chiffres**.
2. **Sur l'autre PC**, ouvre l'app. Au bout de quelques secondes, l'écran de connexion affiche « PC de jeu trouvé » et le nom du PC : clique dessus.
   Inutile de remplir l'adresse et la phrase de passe en dessous, elles servent à la connexion directe au jeu.
3. **Tape le code** à 6 chiffres, puis **Valider**. Le tableau de bord s'affiche.

<table><tr>
<td><img src="docs/captures/pc-trouve.png" alt="Écran de connexion avec le PC de jeu trouvé" width="380"></td>
<td><img src="docs/captures/code-pc.png" alt="Saisie du code d'accès" width="380"></td>
</tr><tr>
<td align="center">Étape 2 : le PC de jeu est trouvé</td><td align="center">Étape 3 : le code</td>
</tr></table>

**Reconnexion :** aux lancements suivants, le second PC se reconnecte seul (si « Se souvenir » est coché), même si l'adresse du PC de jeu a changé.
Si le code a été changé avec **Nouveau**, il redemande le code.

**Le PC de jeu n'apparaît pas ?**
- Vérifie que l'app y est ouverte, avec le partage actif, et que les deux PC sont sur le même réseau.
- Un pare-feu, un VPN ou un Wi-Fi « invité » peut bloquer la recherche (port UDP 8420). Clique sur « Il n'apparaît pas ? Entrer son adresse » et
  tape celle affichée dans **Partage**, par exemple `192.168.1.20:8420`.

**Bon à savoir :**
- Rien à régler dans le jeu, et pas de phrase de passe à recopier sur le second PC.
- Quand le partage est actif, le PC de jeu donne son nom Windows aux appareils du réseau qui le cherchent, jamais le code ni la télémétrie.
  Partage désactivé, il ne répond pas.

**À savoir :** la licence du SDK demande de garder la télémétrie sur l'appareil du joueur et ses
périphériques locaux, sauf transfert expressément prévu par la documentation. Ce relais n'est pas un mode
prévu par la documentation : il est désactivé par défaut, et c'est à toi de décider de l'activer.

API du relais (pour une évolution future) : `GET /api/v1/info` et `GET /api/v1/frame`, avec l'en-tête
`x-code`. Toute route sous `/api/v1` passe par la même vérification du code. `info` annonce `"actions": false` :
aucune action n'est possible par le réseau.

## Tes données

Tout reste sur ton PC. Réglages, phrase de passe (si « Se souvenir » est coché) et code de partage sont gardés
en clair dans le profil Windows de l'app. Seules connexions Internet, toutes vers GitHub : les données de la carte et la
recherche de mise à jour au lancement (désactivable). L'app n'y envoie rien sur toi ; comme tout site, GitHub voit ton adresse IP.

Pour les blueprints et la destination choisie sur la carte, l'app lit `Game.log`, le journal que le jeu écrit dans son dossier. Lecture seule, sur ce PC :
seuls ces noms sont gardés ou affichés, rien n'est envoyé. CIG n'a pas dit si cette lecture est autorisée ; elle sera retirée au besoin.

## Licence

Ce projet reprend le Star Citizen SDK, sous la licence *Star Citizen Developer Terms* (voir `LICENSE`) :
les textes de licence sont aussi dans l'app (écran de connexion > « Licences et mentions ») ;
usage gratuit et non commercial uniquement, à présenter comme non officiel. Les crates du SDK (`crates/`)
sont inchangées, sauf l'ajout de `crates/sc-telemetry-mock/examples/serve_demo.rs` (faux serveur de test).
L'app (`app/`) vient du Telemetry Viewer : le côté Rust est modifié (actions limitées à une liste fermée, sur clic du joueur, lecture de la position au clic, messages en français et en anglais,
mémoire de la fenêtre, relais réseau local), et l'interface est entièrement nouvelle.

## Mettre à jour après un patch du jeu

L'API peut changer d'une version du jeu à l'autre. Si l'app ne reçoit plus de données après un patch,
télécharge le SDK correspondant (https://github.com/cig-oss/starcitizen-sdk/releases), remplace
le dossier `crates/` par le sien, puis reconstruis.

## Compiler et publier sur GitHub (développeurs)

- Chaque envoi de code sur `main` compile l'exe (environ 3 min avec le cache, 11 min sans) et le garde 90 jours en artefact, avec les licences. Une modification
  limitée à la documentation ne lance rien. Pour relancer à la main : onglet **Actions** > **Run workflow**.
- Pour une nouvelle version : change le numéro dans `app/src-tauri/tauri.conf.json` (et `Cargo.toml`, `package.json`), puis
  **Releases** > **Draft a new release**, crée le tag du même numéro (ex. `v1.0.2`) et publie. Si les deux diffèrent, la compilation s'arrête.
  Le zip `STARPIT-telemetrie-vX.Y.Z.zip` (exe et licences) y est joint à la fin de la compilation. Il sert au téléchargement et à la mise à jour
  automatique : ne renomme ni le zip ni l'exe qu'il contient, les apps installées les cherchent sous ces noms.
  Exception : la première Release après la 1.0.1 reçoit aussi `Cockpit-telemetrie.zip`, le nom que cherchent la 1.0.0 et la 1.0.1.
- **Publier une Release l'envoie à tous les utilisateurs** à leur prochain lancement, dès que le zip est joint. Pour un essai,
  coche « Set as a pre-release » : la mise à jour automatique ignore les préversions.
- Pour essayer la mise à jour automatique sous Windows : **Actions** > **Run workflow**, case « Essayer la mise à jour automatique »
  (`app/essai-maj.mjs`, avec une fausse page de Release).

## Traductions (développeurs)

Les textes sont écrits en français dans le code ; leur traduction anglaise est dans `app/src/lang-en.json`, avec le texte français comme clé.
Tout texte affiché passe par `t("…")`. `npm run build` échoue si une traduction manque. Côté Rust, un message s'écrit dans les deux langues : `tr("français", "anglais")`.

## Tester sans le jeu (développeurs)

```
cargo run -p sc-telemetry-mock --example serve_demo     # affiche MOCK_ADDR=127.0.0.1:xxxxx
STARPIT-telemetrie-v1.0.2.exe --endpoint 127.0.0.1:xxxxx        # phrase de passe : demo-pass
```
