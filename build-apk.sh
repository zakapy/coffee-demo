#!/bin/sh
# Сборка отладочного APK: нужны Node 18+, JDK 17 и Android SDK (ANDROID_HOME).
set -e
npm install
npx cap sync android
cd android
echo "sdk.dir=${ANDROID_HOME:?задайте ANDROID_HOME}" > local.properties
./gradlew assembleDebug
echo "APK: android/app/build/outputs/apk/debug/app-debug.apk"
