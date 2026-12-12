# Android setup · 12 December 2026

**Native build blocked pending the owner's SDK license decision.** No SDK terms were accepted, no platform packages were downloaded and no shell or system settings were edited. This report covers tooling only.

## Local evidence

- Apple silicon Mac, macOS 27.3. Node 24.22.0 available. The system Java selector reports no runtime. Setting the Homebrew JDK path for the test process produced OpenJDK and javac 21.0.13.1. Gradle 9.9.4 starts. Use the generated project's Gradle wrapper for the actual build.
- Homebrew Android command-line tools 22.0 are present. The installed sdkmanager warns it is deprecated but its package listing works. The default root under /opt/homebrew/share/android-commandlinetools contains only cmdline-tools. No Android or Java environment overrides were present.
- sdkmanager --list_installed returned no packages and avdmanager list avd returned no devices. Neither adb nor emulator was on PATH. No existing licensed SDK was found in the standard Mac and Linux user paths, Homebrew, or checked alternate locations. A wider filesystem scan stalled and was stopped. Spotlight returned no additional matches. The search cannot rule out an unindexed custom SDK.
- The [Expo support matrix](https://docs.expo.dev/versions/latest/#support-for-android-and-ios-versions) lists SDK 58 with compile API 37 and target API 36. The npm registry's bare template showed Expo ~58.1.3, React 19.3.0 and React Native 0.88.2. These are planning inputs. Verify against the eventual dependency lock and generated Gradle project. The local SDK catalog lists the platform as `platforms;android-37.0`, including the decimal.
- The SDK catalog also listed platform-tools 37.0.3, emulator 37.3.10, Build Tools 37.0.0 and an API 37.0 ARM64 Google APIs image. Availability alone does not prove installation or compatibility.

## Owner action

If an existing licensed SDK is available, provide its directory path only. Otherwise run the following in Terminal to review terms for the specific packages. The [Android SDK manager guide](https://developer.android.com/tools/sdkmanager) explains interactive installation. Accept only terms you have reviewed and agree to. These environment settings last only for the current shell.

```sh
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
mkdir -p "$ANDROID_HOME"
sdkmanager --sdk_root="$ANDROID_HOME" --install \
  "platform-tools" "platforms;android-37.0" "build-tools;37.0.0" \
  "emulator" "system-images;android-37.0;google_apis;arm64-v8a"
```

Once approved, verify the package list, create a dedicated ARM64 phone AVD with the installed image, and check adb device readiness. Confirm the generated project's required NDK, CMake and build tools versions before adding packages. Test the Android build, launch, location denial and expiry, offline behavior, font scaling and TalkBack. No Android build, launch or interaction check has passed yet.
