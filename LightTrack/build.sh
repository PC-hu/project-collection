#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_JAR:=${ANDROID_HOME:?Set ANDROID_HOME or ANDROID_JAR}/platforms/android-35/android.jar}"
: "${BUILD_TOOLS:=${ANDROID_HOME:?Set ANDROID_HOME or BUILD_TOOLS}/build-tools/35.0.0}"
: "${KEYSTORE:?Set KEYSTORE to your local signing keystore (not tracked by Git)}"
: "${KEY_ALIAS:=lighttrack}"
OUT="${OUT:-$PWD/out}"
mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd); rm -rf "$OUT/classes" "$OUT/dex"; mkdir -p "$OUT/classes" "$OUT/dex"
mapfile -t sources < <(find app/src/main/java -name '*.java' | sort)
if [[ -n "${ECJ_JAR:-}" ]]; then java -jar "$ECJ_JAR" -8 -proc:none -classpath "$ANDROID_JAR" -d "$OUT/classes" "${sources[@]}"; else javac -source 8 -target 8 -proc:none -classpath "$ANDROID_JAR" -d "$OUT/classes" "${sources[@]}"; fi
mapfile -t classes < <(find "$OUT/classes" -name '*.class')
"$BUILD_TOOLS/d8" --min-api 35 --lib "$ANDROID_JAR" --output "$OUT/dex" "${classes[@]}"
"$BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest app/src/main/AndroidManifest.xml -o "$OUT/unsigned.apk"
(cd "$OUT/dex" && zip -q -j "$OUT/unsigned.apk" classes*.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" --ks-pass "${KEYSTORE_PASS:-stdin}" --key-pass "${KEY_PASS:-stdin}" --out "$OUT/lighttrack.apk" "$OUT/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT/lighttrack.apk"
"$BUILD_TOOLS/aapt2" dump badging "$OUT/lighttrack.apk" | head -15
