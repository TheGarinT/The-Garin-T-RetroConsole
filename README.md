# Dock 8-bit

Une console portable rétro pour Android : jeux **Amstrad CPC** et **ZX Spectrum**, avec une façade inspirée des mini-consoles d'arcade.

Aucun jeu commercial n'est fourni. Ajoutez vos propres fichiers depuis l'application : `.dsk` `.cdt` `.sna` (Amstrad), `.tap` `.tzx` `.z80` `.szx` `.sna` (Spectrum) ou `.zip`.

## Structure

| Dossier | Contenu |
|---|---|
| `www/` | Interface (HTML/CSS/JS) et émulateurs compilés en WebAssembly |
| `core/` | Frontal libretro en C et script de compilation des émulateurs |
| `android/` | Coque Android (une WebView hors ligne) et script d'assemblage de l'APK |
| `tools/make-demos.js` | Génère les deux mini-jeux de démonstration |
| `test/` | `core.js` : lance un jeu sans interface et capture l'écran. `ui.js` : parcours complet dans Chromium |

Pour ajouter une machine : compiler un autre coeur libretro avec `core/frontend.c`, puis ajouter une entrée dans `SYS` (`www/app.js`).

## Construire l'APK (Ubuntu 24.04)

```sh
sudo apt install aapt dalvik-exchange zipalign apksigner libandroid-23-java openjdk-8-jdk-headless
bash android/build.sh        # -> build/Dock-8bit.apk
```

La clé de signature (`android/dock.keystore`, ou variable `KEYSTORE`) n'est pas dans le dépôt. Sans elle, une nouvelle clé est créée et Android refusera la mise à jour par-dessus une version signée avec l'ancienne.

Recompiler les émulateurs (facultatif) : `sudo apt install emscripten` puis `bash core/build.sh`.

## Licences

- Code de ce dépôt et Fuse : GPL 3 (`LICENSE`). Caprice32 : GPL 2 ou ultérieure.
- Des fichiers du portage libretro de Caprice32 portent une clause d'**usage non commercial** : ne pas vendre l'application.
- Amstrad a aimablement autorisé la redistribution de ses ROM CPC et ZX Spectrum, mais en conserve le copyright. Le BASIC du CPC est copyright Locomotive Software.
- Police Silkscreen : SIL OFL (`www/OFL-Silkscreen.txt`).
