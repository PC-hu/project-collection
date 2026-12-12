#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
export PATH="$JAVA_HOME/bin:$PATH"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
keytool -genkeypair -alias fixture -dname CN=localhost -ext SAN=dns:localhost -keyalg RSA -validity 1 -storetype PKCS12 -keystore "$tmp/fake.p12" -storepass local-test-only >/dev/null
javac -d "$tmp" src/app/pocket/{Model,WakeSession,SpeechGateway}.java tests/{LocalModelTest,WakeSessionTest,SpeechGatewayTest}.java
java -cp "$tmp" app.pocket.LocalModelTest
java -cp "$tmp" app.pocket.WakeSessionTest
java -cp "$tmp" app.pocket.SpeechGatewayTest "$tmp/fake.p12"
