# Pocket Assistant

Android 8+ private assistant demo. Open Pocket Assistant and type **Explain memory**, **Explain battery** or **Explain privacy**. Tap **Talk** for a single on-device utterance on compatible Android 12+ phones. Review the words and tap **Send**. **Stop** cancels audio. An installed offline English voice is needed for **Read reply aloud**.

**Choose memory folder** opens the system picker. Create or select a local subfolder such as Documents/Pocket. Send **task Buy oats** or **note Favorite color is green**, then review and confirm. **Open saved items** shows the folder contents and offers read, export and confirmed delete. Tasks are plain text entries. Cloud storage providers and third-party keyboards have their own data practices. The app never requests recordings or voice samples from the recognizer.

**Ask online…** optionally submits one typed or reviewed request to a trusted HTTPS chat-completions endpoint. Enter the full URL, model and a short-lived gateway token. Check the destination and question before tapping **Send once**. Provider responses can only produce display text. Keep long-lived vendor keys on your gateway. Online recognition and online synthesis are future work.

## Sideload and build

Download the APK from the private chat handoff. Verify its SHA-256, then open it on the phone and grant the opening app permission to install unknown apps if prompted. Alternatively enable USB debugging, authorize your computer and run `adb install PocketAssistant.apk`. Launch **Pocket Assistant**. The demo uses a new test certificate. Future updates require the same signing key. Switching signers requires uninstalling and installing again. The selected external folder survives an uninstall and needs to be selected again.

For a locally signed build, install JDK 17, zip and the Android SDK packages `platforms;android-35` and `build-tools;35.0.0`. From this directory:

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

The shell build uses only Android SDK tools and Java. The script verifies the APK and prints its hash. Use the same password for the store and key. Preserve your own key outside the repository. Different signing keys and archive timestamps change the hash.

[Research](docs/research.md) · [Acceptance criteria](docs/product.md) · [Architecture and roadmap](docs/architecture.md)

[Build and test evidence](docs/verification.md)
