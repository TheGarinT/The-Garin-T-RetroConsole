#!/bin/bash
# Assemble l'APK sans Android Studio (paquets Ubuntu : aapt dalvik-exchange zipalign apksigner libandroid-23-java openjdk-8-jdk-headless)
set -e
A=$(cd "$(dirname "$0")" && pwd); B=$A/../build/apk; J=/usr/lib/android-sdk/platforms/android-23/android.jar; J8=/usr/lib/jvm/java-8-openjdk-amd64
unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
rm -rf "$B"; mkdir -p "$B/cls" "$B/assets"; cp -r "$A/../www" "$B/assets/www"
$J8/bin/javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath $J -d "$B/cls" $(find "$A/src" -name '*.java')
(cd "$B" && dalvik-exchange --dex --min-sdk-version=24 --output=classes.dex cls)
aapt package -f -M "$A/AndroidManifest.xml" -S "$A/res" -A "$B/assets" -I $J --target-sdk-version 34 --min-sdk-version 24 -0 wasm -0 woff2 -0 arsc -F "$B/u.apk"
(cd "$B" && aapt add u.apk classes.dex >/dev/null)
zipalign -f -p 4 "$B/u.apk" "$B/a.apk"
KS=${KEYSTORE:-$A/dock.keystore}
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass dock8bit -keypass dock8bit -alias dock -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Dock 8-bit"
apksigner sign --ks "$KS" --ks-pass pass:dock8bit --out "$A/../build/Dock-8bit.apk" "$B/a.apk"
apksigner verify --verbose --min-sdk-version 24 "$A/../build/Dock-8bit.apk" | head -5
aapt dump badging "$A/../build/Dock-8bit.apk" | head -8; ls -la "$A/../build/Dock-8bit.apk"
