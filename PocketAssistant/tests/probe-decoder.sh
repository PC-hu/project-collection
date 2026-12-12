#!/usr/bin/env bash
# Tests the decoder and native binary from an already-built APK on an x86_64 emulator.
set -euo pipefail
proj=$(cd "$(dirname "$0")/.." && pwd)
: "${JAVA_HOME:?}" "${ANDROID_HOME:?}"
apk="$proj/build/PocketAssistant.apk"
tmp=$(mktemp -d)
adb="$ANDROID_HOME/platform-tools/adb"
target="/data/local/tmp/pocket-probe-$$"
trap 'rm -rf "$tmp"; "$adb" shell rm -rf "$target"' EXIT
cd "$tmp"
mkdir classes dex
unzip -q "$apk" 'assets/wake/*' 'lib/x86_64/*'
repo=${WAKE_SOURCE:?Point to pinned pocketsphinx-android-demo checkout}
test "$(git -C "$repo" rev-parse HEAD)" = 8f5ccb88eb24eb5155f52a7366911e5c615e254e
unzip -p "$repo/aars/pocketsphinx-android-5prealpha-release.aar" classes.jar > bindings.jar
"$JAVA_HOME/bin/javac" --release 8 -cp bindings.jar -d classes "$proj/src/app/pocket/Keyword.java" "$proj/tests/KeywordProbe.java"
"$JAVA_HOME/bin/jar" cf runner.jar -C classes app/pocket/KeywordProbe.class
"$ANDROID_HOME/build-tools/35.0.0/d8" --min-api 26 --output dex runner.jar
for voice in slt rms awb; do
  for kind in positive negative; do
    words='oh mighty computer'
    if [[ "$kind" = negative ]]; then words='please open the kitchen door'; fi
    ffmpeg -v error -f lavfi -i "flite=text='$words':voice=$voice" -af 'adelay=400,apad=pad_dur=1' -ar 16000 -ac 1 -f s16le "$kind-$voice.pcm"
  done
done
"$adb" shell mkdir -p "$target"
"$adb" push assets/wake lib/x86_64/libpocketsphinx_jni.so dex/classes.dex "$apk" *.pcm "$target/"
"$adb" shell "cd $target && chmod 444 classes.dex PocketAssistant.apk && LD_LIBRARY_PATH=$target CLASSPATH=$target/classes.dex:$target/PocketAssistant.apk app_process /system/bin app.pocket.KeywordProbe wake negative*.pcm positive*.pcm"
