#!/bin/bash
# Builds NetwArc-prototype.apk without Gradle (Ubuntu packages: aapt apksigner zipalign android-sdk-platform-23 dalvik-exchange, plus a JDK).
set -e
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
rm -rf build && mkdir -p build/gen build/classes build/dex
aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -A assets -I $JAR -F build/unsigned.apk -0 mp4
javac --release 8 -nowarn -cp $JAR -d build/classes $(find src build/gen -name '*.java')
dalvik-exchange --dex --output=build/dex/classes.dex build/classes
cd build && aapt add unsigned.apk classes.dex >/dev/null 2>&1 || (cp dex/classes.dex . && aapt add unsigned.apk classes.dex) ; cd ..
zipalign -f -p 4 build/unsigned.apk build/aligned.apk
[ -f netwarc.keystore ] || keytool -genkeypair -keystore netwarc.keystore -alias netwarc -keyalg RSA -keysize 2048 -validity 10000 -storepass netwarc123 -keypass netwarc123 -dname "CN=NetwArc Prototype, O=NetwArc, C=IN" >/dev/null 2>&1
apksigner sign --ks netwarc.keystore --ks-key-alias netwarc --ks-pass pass:netwarc123 --key-pass pass:netwarc123 --min-sdk-version 23 --out NetwArc-prototype.apk build/aligned.apk
apksigner verify --print-certs NetwArc-prototype.apk | head -3
ls -la NetwArc-prototype.apk
