#!/usr/bin/env bash
# Source from build.sh after creating its temporary build directory.
revision=8f5ccb88eb24eb5155f52a7366911e5c615e254e
repo=${WAKE_SOURCE:-"$tmp/wake-source"}
if [[ -z ${WAKE_SOURCE:-} ]]; then
  git init -q "$repo"
  git -C "$repo" fetch -q --depth 1 https://github.com/cmusphinx/pocketsphinx-android-demo.git "$revision"
  git -C "$repo" checkout -q --detach FETCH_HEAD
fi
test "$(git -C "$repo" rev-parse HEAD)" = "$revision"
git -C "$repo" diff --quiet HEAD --
mkdir -p "$tmp/assets/wake" "$tmp/assets/licenses" "$tmp/native"
cp -r "$repo/models/src/main/assets/sync/en-us-ptm" "$tmp/assets/wake/"
cp "$repo/LICENSE" "$tmp/assets/licenses/demo.txt"
cp "$repo/models/src/main/assets/sync/en-us-ptm/README" "$tmp/assets/licenses/acoustic-model.txt"
cp notices/* "$tmp/assets/licenses/"
printf 'oh OW\nmighty M AY T IY\ncomputer K AH M P Y UW T ER\n' > "$tmp/assets/wake/phrase.dict"
unzip -q "$repo/aars/pocketsphinx-android-5prealpha-release.aar" classes.jar 'jni/*' -d "$tmp/native"
mv "$tmp/native/jni" "$tmp/native/lib"
