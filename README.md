# ChronicTube — Native Android (Flutter + Kotlin)

Standalone native Android source project for **ChronicTube** built with **Flutter 3.24.x**, **Kotlin**, and **`youtubedl-android` (`0.18.1`: `yt-dlp` + `FFmpeg` + `aria2c`)**.

This project compiles directly to an installable `.apk` locally or via GitHub Actions with zero web wrapper.

---

## Features

- **Native Download Engine** (`EngineBridgeHandler.kt`):
  - Bundles `io.github.junkfood02.youtubedl-android:{library,ffmpeg,aria2c}:0.18.1`.
  - Streams live progress events to Dart over `EventChannel` (`com.almuarif17.chronictube/engine_events`).
  - Automatic fallback retries with Chrome TLS impersonation (`FORBIDDEN`) and `libaria2c.so` acceleration.
  - Built-in `yt-dlp` Stable & Nightly self-updater inside Settings.
- **Multi-Threaded Byte-Range Engine** (`lib/services/multi_threaded_downloader.dart`):
  - Single stream below 20 MB; parallel contiguous byte-range chunks (4–16 threads) above 20 MB when the server returns `Accept-Ranges: bytes`.
  - Resumable `.tmp` part files, exponential backoff retries, ordered merge, byte-length check, and optional SHA-256 checksum verification.
- **Smart Link Inspection & Share Intents**:
  - Clipboard link watcher on app resume + Android `ACTION_SEND` share target.
  - Instant matte bottom sheet with detected format options and thread count selector.
- **5-Tab Matte Dark UI (Zero Glow)**:
  - **Home**: Default YouTube search bar + unlimited editable bookmarked websites.
  - **Downloads**: Unlimited queue, batch multi-URL import, pause/resume/retry/remove.
  - **Player**: Native `video_player` playback, saved library, optional Gemini AI Organizer (refuses vault-locked files).
  - **Vault**: 4-digit keypad with Primary + Decoy PIN support.
  - **Settings**: Built-in & custom matte Look Packs, Personalization, Downloads & Sourcing, `yt-dlp` updater, live GitHub Repo Update Tracker (`Almuarif17/ChronicTube`) with auto-preview dialog, and About.

---

## Build Locally

### Prerequisites
- **Flutter SDK** `3.24.x` (pinned in GitHub Actions to `3.24.5`)
- **Java JDK** `17`
- **Android SDK** (`compileSdk 35`, `minSdk 24`, `targetSdk 35`)

### 1. Direct Build (with `yt-dlp` + FFmpeg + `aria2c`)
```bash
flutter pub get
flutter test
flutter build apk --release --dart-define=SOCIAL_ENGINE=true
```
Output APK: `build/app/outputs/flutter-apk/app-release.apk`

### 2. Store-Compliant Build (HTTP / RSS / Open Repos only)
```bash
flutter build apk --release --dart-define=SOCIAL_ENGINE=false
```

### 3. Optional: Enable AI Organizer
Pass your Gemini API key at build time (never hardcoded in source):
```bash
flutter build apk --release --dart-define=SOCIAL_ENGINE=true --dart-define=GEMINI_API_KEY=your_key_here
```

---

## GitHub Releases & In-App Android Updates

The app is wired to check the stable GitHub Release for `Almuarif17/ChronicTube` (automatically on launch and resume, up to once every six hours). When it finds a higher versionCode, it can prompt, download the ARM64 APK, verify its SHA-256, check package/version/signature identity, and open Android's package installer. Android still requires the user to approve the install; updates are not silent.

The production workflow is `.github/workflows/release-android.yml`. It runs on a pushed `v*` tag, validates tests/version, builds a release-signed ARM64 APK, and publishes the APK plus `release.json` and `SHA256SUMS.txt` to GitHub Releases. The in-app updater requires the `release.json` asset and its schema/fields; do not rename or omit it.

### One-time GitHub setup

1. Enable GitHub Actions for the repository `Almuarif17/ChronicTube` and push this project, including `.github/workflows/release-android.yml`.
2. In **Settings → Secrets and variables → Actions**, create repository secrets named `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. Obtain their values only from the private signing setup bundle; never commit, email, or put that bundle in Drive.
3. Make sure Actions are allowed to write repository contents/releases (the workflow requests `contents: write`).
4. Push a tag that exactly matches `pubspec.yaml`'s version name. For the bootstrap version, that is `v2.2.0`; the next release must first increase both the semantic version and integer build number in `pubspec.yaml` (for example, `2.2.1+3`) and then use the matching tag (`v2.2.1`).
5. Confirm the workflow succeeds and the published stable release contains an ARM64 APK, `release.json`, and `SHA256SUMS.txt`. Do not mark a release as prerelease or draft.

The release workflow currently has a repository guard for exactly `Almuarif17/ChronicTube`. If this source is moved to another repository, update that guard and the app's configured repository before using in-app updates.

### Local builds

For development, `flutter build apk --release --dart-define=SOCIAL_ENGINE=true` builds a debug-signed APK unless the `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` environment variables are supplied. Only builds signed with the persistent release key can update the bootstrap app in place.

See [`GITHUB_RELEASE_SETUP.md`](GITHUB_RELEASE_SETUP.md) for the operator handoff checklist. Protect the PKCS12 release keystore with an offline backup: losing it prevents future in-place updates for existing installs.

---

## Package Name & Project Structure

- `android/app/src/main/kotlin/com/almuarif17/chronictube/` — `ChronicTubeApp.kt`, `MainActivity.kt`, `EngineBridgeHandler.kt`
- `lib/core/` — `feature_flags.dart`, `theme_packs.dart`, `storage_service.dart`
- `lib/domain/` — `models.dart`
- `lib/services/` — `chunk_planner.dart`, `multi_threaded_downloader.dart`, `engine_bridge.dart`, `smart_clipboard_service.dart`, `download_coordinator.dart`, `repo_update_service.dart`, `ai_organizer_service.dart`
- `lib/state/` — `app_controller.dart`
- `lib/ui/` — `app_shell.dart`, `home_screen.dart`, `downloads_screen.dart`, `player_screen.dart`, `vault_screen.dart`, `settings_screen.dart`, and `widgets/`
- `test/` — `chunk_planner_test.dart`
