# ChronicTube — GitHub Releases and In-App Update Handoff

## Current state

The update path is already implemented in the app; this is not a blank template. The app defaults to the public repository `Almuarif17/ChronicTube`, checks for the latest stable GitHub Release on launch and resume (at most once every six hours), and can display the available-update prompt. It downloads the ARM64 APK from the release, validates the asset URL, size and SHA-256, then Android-side code checks the package name, increasing versionCode and signing certificate before opening Android's installer.

Android requires user approval. On the first in-app update, the user may also need to allow ChronicTube to install unknown apps in Android settings. No silent install is attempted.

**Not yet confirmed:** GitHub secrets have not been entered in the repository, a tagged GitHub Release has not yet been published by Actions, and the full in-app download/install flow has not been device-tested.

## One-time repository setup

Target repository: **`Almuarif17/ChronicTube`**. The release workflow contains a guard that skips other repositories. The repository must be public because the app calls the unauthenticated GitHub Releases API; private releases cannot be fetched by this app as currently implemented.

1. Replace the repository's current web-app working tree with the complete Flutter project at the repository root, including `.github/workflows/release-android.yml`. Keep the old web app backed up if needed; do not merge or release its `arena/...` React/Vite branch.
2. Enable GitHub Actions for the repository. In **Settings → Actions → General**, allow Actions and ensure the workflow is allowed to create releases/write repository contents. The workflow declares `contents: write` permission.
3. In **Settings → Secrets and variables → Actions → New repository secret**, add these four exact repository secret names:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
4. Get the values only from the private setup bundle at `/home/user/ChronicTube-private-signing/GITHUB_ACTIONS_SECRETS.txt`. Enter them directly into the GitHub secret form. Do not commit the bundle, upload it to Drive, send it by email/chat, or paste it into an issue. Keep `/home/user/ChronicTube-private-signing/ChronicTube-release.p12` backed up offline and private; all future APKs must use this same key to update the installed app in place.
5. Push a version tag matching `pubspec.yaml`. The current bootstrap is `version: 2.2.0+2`, so the matching initial release tag is `v2.2.0`. The workflow checks that the tag's version equals the pubspec semantic version and that a numeric build number exists.

## First publication and each future release

The current bootstrap is already version **2.2.0 / versionCode 2**. Publishing `v2.2.0` creates the public release endpoint the app will check, but it is not an update for an already-installed 2.2.0 app. For the next actual update, first increase both values in `pubspec.yaml` (example only: `version: 2.2.1+3`), commit and push that change, then push the matching tag `v2.2.1`:

```bash
git tag v2.2.1
git push origin v2.2.1
```

Use a new, higher integer build number for every release. Do not reuse a tag, lower the versionCode, mark the stable release as a prerelease/draft, or switch the package ID/signing key.

## What the release workflow does

`.github/workflows/release-android.yml` runs on `v*` tags. It checks out the tagged source, installs Java 17 and Flutter 3.24.5, resolves packages, runs Flutter analysis and tests, loads the signing keystore from Actions secrets, validates version/tag consistency, builds the signed **ARM64** release APK with the social engine enabled, verifies the APK signature, and publishes the APK plus `release.json` and `SHA256SUMS.txt` to GitHub Releases.

The app requires the `release.json` asset with package `com.almuarif17.chronictube`, version, higher versionCode, tag, ARM64 APK name/URL and SHA-256. The workflow generates this manifest and checksum; do not rename or remove them or hand-edit the APK URL. A stable release should show all three assets: `ChronicTube-<version>-arm64-v8a.apk`, `release.json`, and `SHA256SUMS.txt`.

## GitHub operator checklist

- [ ] Public repository is exactly `Almuarif17/ChronicTube`.
- [ ] `.github/workflows/release-android.yml` is on the default branch.
- [ ] Actions enabled; all four signing secrets entered directly from the private bundle.
- [ ] `v2.2.0` initial release workflow completes successfully and publishes the three assets.
- [ ] For an actual update test, bump pubspec to a higher semantic version and build number, push the matching `v*` tag, and confirm a stable Release is published.
- [ ] On a device with the signed bootstrap installed, enable update checks in ChronicTube Settings; check for the newer release, approve Android's installer prompt, and confirm the app reports the new version.

## Short note

The app-side updater gateway is already wired: stable GitHub Release discovery, automatic prompt, APK download, SHA-256 verification, package/version/signature checks, and Android installer handoff. The remaining setup is to add the four GitHub Actions secrets, publish the initial `v2.2.0` stable Release, and then publish a higher version/tag to exercise the update path. Keep the signing key private and unchanged; Android still requires install confirmation.
