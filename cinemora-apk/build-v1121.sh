#!/bin/bash
# CINEMORA 1.1.21 (versionCode 17) — real Monetag ads, hosted client — no-Gradle build, same method as GoFind.
# javac -> d8 -> aapt2 compile/link (assets bundled) -> add classes.dex
# -> zipalign -> apksigner.
set -e
export JAVA_HOME="$HOME/workspace/tools/jdk-17.0.21.1+2"
export PATH="$JAVA_HOME/bin:$PATH"
ROOT="$HOME/workspace/cinemora-apk"
OUT="$ROOT/build/v1121"
SDK="$HOME/workspace/gofind-apk/android-sdk"
BT="$SDK/build-tools/34.0.0"
AJAR="$SDK/platforms/android-34/android.jar"
mkdir -p "$OUT/classes" "$OUT/dex"

echo "== javac =="
javac -encoding UTF-8 -source 17 -target 17 -cp "$AJAR" -d "$OUT/classes" \
  "$ROOT/app/src/main/java/com/nexlink/cinemora/"*.java

echo "== d8 =="
"$BT/d8" --output "$OUT/dex" "$OUT/classes/com/nexlink/cinemora/"*.class

echo "== aapt2 compile =="
"$BT/aapt2" compile --dir "$ROOT/app/src/main/res" -o "$OUT/compiled-res.zip"

echo "== aapt2 link =="
"$BT/aapt2" link -o "$OUT/app-unsigned.apk" \
  --manifest "$ROOT/app/src/main/AndroidManifest.xml" \
  -I "$AJAR" \
  -A "$ROOT/app/src/main/assets" \
  --version-code 23 --version-name "1.1.21" \
  --min-sdk-version 24 --target-sdk-version 34 --auto-add-overlay \
  "$OUT/compiled-res.zip"

echo "== add classes.dex =="
cp "$OUT/dex/classes.dex" "$OUT/classes.dex"
cd "$OUT" && zip -j app-unsigned.apk classes.dex >/dev/null && cd "$ROOT"

echo "== zipalign =="
"$BT/zipalign" -f 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"

echo "== apksigner sign =="
"$BT/apksigner" sign --ks "$ROOT/cinemora.keystore" --ks-key-alias cinemora \
  --ks-pass pass:android --key-pass pass:android \
  --out "$ROOT/CINEMORA-1.1.21.apk" "$OUT/app-aligned.apk"

echo "== verify =="
"$BT/apksigner" verify --verbose "$ROOT/CINEMORA-1.1.21.apk"
"$BT/aapt2" dump badging "$ROOT/CINEMORA-1.1.21.apk" | head -8
ls -l "$ROOT/CINEMORA-1.1.21.apk"
sha256sum "$ROOT/CINEMORA-1.1.21.apk"
echo BUILD-DONE
