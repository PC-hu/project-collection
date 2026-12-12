#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set Android SDK root}" "${JAVA_HOME:?Set JDK 17 root}"
: "${KEYSTORE:?Supply external keystore}" "${KEY_ALIAS:?Supply key alias}" "${STORE_PASS:?Supply keystore password}"
export PATH="$JAVA_HOME/bin:$PATH"
tools="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/classes" "$tmp/dex" build
source ./wake-deps.sh
javac -classpath "$tmp/native/classes.jar" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform:$tools/core-lambda-stubs.jar" -d "$tmp/classes" src/app/pocket/*.java
jar cf "$tmp/classes.jar" -C "$tmp/classes" .
"$tools/d8" --release --min-api 26 --lib "$platform" --output "$tmp/dex" "$tmp/classes.jar" "$tmp/native/classes.jar"
"$tools/aapt2" link -A "$tmp/assets" -I "$platform" --manifest AndroidManifest.xml -o "$tmp/package.apk"
(cd "$tmp/native" && zip -qr "$tmp/package.apk" lib)
(cd "$tmp/dex" && zip -q "$tmp/package.apk" classes.dex)
"$tools/zipalign" -f -p 4 "$tmp/package.apk" "$tmp/aligned.apk"
"$tools/apksigner" sign --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" --ks-pass env:STORE_PASS --out build/PocketAssistant.apk "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs build/PocketAssistant.apk
sha256sum build/PocketAssistant.apk
