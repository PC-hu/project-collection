# Pocket Assistant

Android 8+ private assistant demo. Open Pocket Assistant and type **Explain memory**, **Explain battery** or **Explain privacy**. Tap **Talk** for a single on-device utterance on compatible Android 12+ phones. Review the words and tap **Send**. **Stop** cancels audio. An installed offline English voice is needed for **Read reply aloud**.

**Choose memory folder** opens the system picker. Create or select a local subfolder such as Documents/Pocket. Send **task Buy oats** or **note Favorite color is green**, then review and confirm. **Open saved items** shows the folder contents and offers read, export and confirmed delete. Tasks are plain text entries. Cloud storage providers and third-party keyboards have their own data practices. The app never requests recordings or voice samples from the recognizer.

**Ask online…** optionally submits one typed or reviewed request to a trusted HTTPS chat-completions endpoint. Enter the full URL, model and a short-lived gateway token. Check the destination and question before tapping **Send once**. Provider responses can only produce display text. Keep long-lived vendor keys on your gateway. For voice providers use the separate **Speech gateway…** action described below.

## Hands-free and speech providers in 0.2

Tap **Hands-free session…**, allow microphone and notification access, then tap again and confirm **Start**. Say **oh mighty computer** while this screen is open. The session ends after one detection, after five minutes, when you leave, or when you tap **Stop** in the app or notification. The optional checkbox opens one on-device transcription after the phrase on compatible Android 12+ phones. Pause after the phrase and wait for the listening indication. With the box clear, the app displays the detection and releases the microphone. This phrase can be spoken by anyone nearby.

**Speech gateway…** offers two independent, one-request adapters. Supply the full trusted HTTPS endpoint and an optional short-lived token each time. For transcription, explicitly record a new clip, finish, and confirm the destination before sending. For synthesis, review the displayed reply and destination before sending. A wake event cannot call either adapter. The gateway contract uses HTTP POST with an optional bearer token. STT accepts RFC 2586 big-endian mono PCM with Content-Type `audio/L16;rate=16000;channels=1` and returns UTF-8 `text/plain`. TTS accepts UTF-8 text and returns the same PCM format. Use a gateway that implements this contract to bridge to a paid provider. The phone limits requests to 15 seconds and synthesis responses to 30 seconds. The destination may retain what you send.

## Sideload and build

Download the APK from the private chat handoff. Verify its SHA-256, then open it on the phone and grant the opening app permission to install unknown apps if prompted. Alternatively enable USB debugging, authorize your computer and run `adb install PocketAssistant.apk`. Launch **Pocket Assistant**. The demo uses a new test certificate. Future updates require the same signing key. Switching signers requires uninstalling and installing again. The selected external folder survives an uninstall and needs to be selected again.

For a locally signed build, install Git, JDK 17, zip, unzip and the Android SDK packages `platforms;android-35` and `build-tools;35.0.0`. From this directory:

```sh
export JAVA_HOME=/path/to/jdk17 ANDROID_HOME=/path/to/android-sdk
export KEYSTORE=/private/location/pocket.jks KEY_ALIAS=pocket
# Only when creating your own key
keytool -genkeypair -keystore "$KEYSTORE" -alias "$KEY_ALIAS" -keyalg RSA -keysize 3072 -validity 3650
read -rsp 'Keystore password: ' STORE_PASS && export STORE_PASS
./build.sh
unset STORE_PASS
adb install -r build/PocketAssistant.apk
python3 tests/smoke.py
```

The build fetches the pinned PocketSphinx demo commit. To build offline point WAKE_SOURCE to a clean checkout of that revision. Native libraries cover ARMv7, ARM64, x86 and x86_64. Run `tests/run-host.sh` for the fake HTTPS provider and state-machine tests. Run `tests/probe-decoder.sh` with an x86_64 emulator, WAKE_SOURCE and FFmpeg with Flite for synthetic audio tests. The script verifies the APK and prints its hash. Use the same password for the store and key. Preserve your own key outside the repository. Different signing keys and archive timestamps change the hash.

[Research](docs/research.md) · [Acceptance criteria](docs/product.md) · [Architecture and roadmap](docs/architecture.md)

[Build and test evidence](docs/verification.md)
