# ChronicTube — GitHub Releases and In-App Update Handoff

## Verified state

- Repository: `Almuarif17/ChronicTube`.
- Tagged source: `v2.2.1` at `c900926`, `pubspec.yaml` version `2.2.1+3` (Android versionCode 3).
- The v2.2.1 Actions run failed during **Build signed ARM64 APK**. No APK/manifest/checksum assets were published by that failed workflow. The tag must not be moved or recreated.
- The public v2.2.0 APK is signed with a certificate that differs from the supplied bootstrap APK. It is not a valid in-place update for that bootstrap. Keep v2.2.0 immutable and use the persistent certificate for every future APK.
- The private signing bundle in the local secure workspace was validated without printing its values. It decodes to the expected PKCS#12 file, its store password and alias open the expected certificate, and a local ARM64 release build completed with the expected bootstrap signer. This proves the **local bundle/build path**, not that GitHub's four stored secrets currently match it.
- No end-to-end Android install/update has been tested; no Android device/emulator was attached in the test environment.

## Signing material: handle privately

The four Repository Actions secrets must be entered from the private local bundle at `/home/user/ChronicTube-private-signing/GITHUB_ACTIONS_SECRETS.txt`:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Do not paste any value into chat, an issue, email, Drive, or source control. Do not replace the persistent keystore with a newly generated key. Standard line wrapping in Base64 is ordinarily accepted by GNU `base64 --decode`; more important checks are whether decoding succeeds, the PKCS#12 opens with the store password, the alias is present, and its certificate fingerprint matches the bootstrap.

The improved release workflow now performs a keystore/password/alias/fingerprint preflight before Gradle. It also refuses to publish unless the resulting APK signer matches the expected bootstrap certificate. Do not publish a build that lacks these checks.

## Release process

1. Commit the signing-workflow safeguards and tests to the default branch, without including any signing material.
2. Keep the existing `v2.2.1` tag immutable. Because its tagged workflow source predates the local safeguards, release the next build from a new monotonically higher version/tag after the changes are committed (for example, `2.2.2+4` / `v2.2.2`).
3. In GitHub Repository Settings → **Secrets and variables → Actions**, ensure all four secret values are freshly entered from the private bundle. Never expose the values to a collaborator or agent.
4. Push the code commit, then push its matching new `v*` tag. Watch the release workflow in Actions. The new preflight should either confirm the PKCS#12 store/alias and bootstrap fingerprint, or fail before Gradle with a clear error. Do not repeatedly rerun an unchanged failure.
5. Before installation, verify the APK package is `com.almuarif17.chronictube`, version/versionCode are increasing, the APK signature is valid, and signer SHA-256 matches the bootstrap. The release workflow now automates these checks and refuses publication on mismatch.
6. Confirm the release contains all three assets: `ChronicTube-<version>-arm64-v8a.apk`, `release.json`, and `SHA256SUMS.txt`.
7. Only then install over the bootstrap on an Android device and confirm Android accepts the update without uninstalling. The user must approve Android's installer prompt; silent installation is not attempted.

## What the release workflow does

`.github/workflows/release-android.yml` runs on `v*` tags. It checks out the tagged source, installs Java 17 and Flutter 3.24.5, runs analysis/tests, decodes the private keystore, validates the PKCS#12 store password and alias, confirms the private key is recoverable, checks the bootstrap certificate fingerprint, validates tag/version consistency, and builds a signed ARM64 APK. It then verifies the built APK's signer against the same fingerprint before generating the checksum/manifest or publishing. Existing release tags can be safely updated with the newly built assets rather than failing just because a release entry already exists.

The release manifest must keep package `com.almuarif17.chronictube`, the matching version/versionCode, tag, ARM64 APK name/URL, and SHA-256. The app-side updater checks the release metadata and requires the APK package, higher versionCode, and expected signing certificate before opening Android's installer.

## Separate download-test status

The repository test fixture `test/multi_threaded_downloader_integration_test.dart` exercises valid parallel byte ranges, ignored-Range fallback, malformed `Content-Range` fallback, transient 503 retry, partial-chunk resume, and a small single-stream download against a local HTTP fixture. The current complete Flutter test suite passes. Public-site metadata probes are not equivalent to actual Android downloads and do not establish support for protected, inaccessible, or unverified media sources.
