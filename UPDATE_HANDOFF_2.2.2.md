# ChronicTube 2.2.2+4 source handoff

This archive is a **source handoff**, not a built APK and not a release. It is prepared for review/application to the GitHub repository's next release branch.

## What is included

- The current Flutter/Android application source and dependency lockfile.
- Shared-link inspection state, bounded timeouts/cancellation, categorized failure handling, and video/audio format metadata.
- The in-app browser, selected-engine search flow, and compact expandable bookmark UI.
- Persisted system/light/dark appearance selection and theme updates.
- The tests added for search URL construction, format metadata, and theme preference persistence.
- Existing repository workflow/docs and other local source changes present in the workspace checkout. Review the complete source against the repository before merging; some release-hardening changes in this checkout were already local and unpushed before this UI task.

## Validation state

- `flutter analyze`: clean.
- `flutter test`: all 23 tests passed.
- Android debug APK build: **not completed** in this environment; Gradle stalled during Android dependency/build tasks. This archive must not be treated as a tested APK.
- Facebook/TikTok and login-required behavior: **not device-verified**. Test representative public links, blocked links, and login-required links on an Android device. Do not bypass authentication, paywalls, DRM, or private-content controls.

## Before release

1. Review and apply the source changes to the GitHub repository; this archive has not been committed or pushed.
2. Confirm `pubspec.yaml` is `2.2.2+4` and create the corresponding new release tag only after review.
3. Run the Android release workflow and verify the generated APK signature matches the bootstrap certificate before publishing.
4. Keep signing secrets/keystore private. They are not included in this archive.
5. Test install/update and link inspection on-device before describing the release as ready.
