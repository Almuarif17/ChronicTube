# ChronicTube Download Test Lab — Findings and Next Steps

**Run date:** 20 December 2026 (Africa/Lagos)
**Project:** `Almuarif17/ChronicTube`
**Scope:** Repeatable download/network tests, social-engine smoke probes, and a clear boundary between verified behaviour and untested media/device behaviour.

## Executive summary

The repeatable **local direct-download test lab is in place**. It exercises the app's Dart `MultiThreadedDownloader` against a local HTTP server, with exact byte/hash verification. The full Flutter suite now passes: **20 tests passed**, including six downloader integration scenarios. Dart analysis reports **no errors** and three existing informational brace-style notices in `lib/ui/settings_screen.dart`.

A limited, read-only social extractor probe was also run from the Linux sandbox. It tested metadata extraction only, not downloads, using both the packaged yt-dlp executable extracted from the project's Android dependency and a newer desktop yt-dlp version. Results varied by extractor version and by current access restrictions. **This is not proof of app support for any social site**: no Android device/emulator was available, and no in-app native yt-dlp, aria2, FFmpeg, format conversion, or update flow ran end-to-end.

## Release/signing audit of the actual v2.2.1 tag

The provided workspace copy was still at `2.2.0+2` and had no Git metadata, so I checked out the actual public `v2.2.1` tag (`c900926`) into `/home/user/ChronicTube-v2.2.1-review` before auditing. The tag has `2.2.1+3`; the new downloader integration fixture and this report have been copied into that review tree.

The private local bundle was checked without printing passwords or the full encoded keystore: its Base64 decodes byte-for-byte to the private `.p12`; the store password and alias open the expected certificate; and the key password opens the private key. A local ARM64 release build from the v2.2.1 tagged source succeeded with the local persistent-key bundle. The resulting APK was signature-verified and reported package `com.almuarif17.chronictube`, version `2.2.1`, versionCode `3`, and the bootstrap-matching signer fingerprint. This validates local signing inputs and Android build configuration; it does **not** reveal or prove what is currently stored in GitHub Actions secrets.

I updated the review copy's release workflow and Gradle signing configuration to: (1) validate the PKCS#12 store password and alias before Gradle; (2) fail early if the expected bootstrap certificate fingerprint differs; (3) require release signing in tagged release builds instead of silently accepting debug signing; (4) explicitly declare PKCS#12; (5) verify the finished APK signer before any release assets are published; and (6) upload assets with `--clobber` if a release entry already exists. The preflight and artifact-generation scripts were exercised locally with the private local bundle and the verified APK. The preflight now also makes a temporary certificate request to confirm the alias's private key is recoverable, without logging password values or retaining the temporary CSR. Workflow YAML and all embedded shell scripts parse successfully. Gradle's `signingReport` passes with the local bundle, and the missing-signing guard fails as intended when signing variables are absent.

The full test suite in the actual v2.2.1 review tree passes (20 tests), and analyzer reports no errors (three informational brace-style notices). A second full ARM64 build after the final hardening edits did not finish within the sandbox time limit; the earlier full build of the same v2.2.1 source and private bundle did succeed. The GitHub Actions logs remain inaccessible without repository sign-in, so the precise error from run `51009884826` cannot be confirmed here. The safeguards are prepared in the local review tree and must be committed and pushed before a new tagged workflow can use them.

## What is implemented and repeatable

Test fixture: `test/multi_threaded_downloader_integration_test.dart`

The fixture starts a loopback HTTP server and uses deterministic payload bytes. It checks the final output's exact length and SHA-256, so a successful status alone cannot hide missing, duplicated, or reordered bytes.

| Local HTTP scenario | Result | What the check establishes |
|---|---|---|
| Valid parallel byte ranges | PASS | Four requested chunks were downloaded and merged into the exact original byte sequence. Temporary part files were removed. |
| Server ignores Range and returns HTTP 200 | PASS | The downloader abandons chunk assembly and falls back to one stream; the final file is exact. |
| `Content-Range` does not match the requested range | PASS | Invalid range metadata triggers the same safe single-stream fallback. |
| One transient HTTP 503 for each range | PASS | Each chunk is retried and then assembled correctly. |
| Pre-existing partial first chunk | PASS | Resume starts at the saved byte offset and produces the original complete file. |
| Small direct file / one-stream strategy | PASS | Single-stream download writes exact bytes for a small file. |

Run just this lab:

```sh
export HOME=/home/user/chronictube-test-home
export PUB_CACHE=/home/user/chronictube-test-home/.pub-cache
/home/user/.cache/flutter-sdk/flutter/bin/flutter test --no-pub test/multi_threaded_downloader_integration_test.dart
```

Run the full suite and static analysis:

```sh
export HOME=/home/user/chronictube-test-home
export PUB_CACHE=/home/user/chronictube-test-home/.pub-cache
/home/user/.cache/flutter-sdk/flutter/bin/flutter test --no-pub
/home/user/.cache/flutter-sdk/flutter/bin/dart analyze lib test
```

**Observed final run:** full suite `All tests passed!` (20 tests); analyzer `3 issues found`, all informational `curly_braces_in_flow_control_structures` notices at `lib/ui/settings_screen.dart:259`, `:293`, and `:315` (no errors).

The tests are deliberately network-independent and repeatable. They do **not** simulate a real ISP, CDN, TLS/proxy behaviour, or a media file parser.

## Social extractor smoke probes (metadata only)

### Packaged engine version

The project declares `io.github.junkfood02.youtubedl-android:library:0.18.1`. Inspecting that dependency's bundled yt-dlp script showed version **2025.11.12**. The script was extracted to a temporary directory and run on Linux with the system Python. This tests extractor logic from the packaged script, but not Android's JNI/native libraries, MethodChannel bridge, app permissions, or device runtime.

| Public test URL / extractor | Result with packaged yt-dlp 2025.11.12 | Diagnostic summary |
|---|---|---|
| YouTube test video `DTi8wZ1a1TA` | FAIL | YouTube requested sign-in / bot confirmation. |
| Dailymotion video `x5kesuj` | FAIL | No video formats found in this extractor version. |
| SoundCloud public test track | PASS | Metadata returned; 2 formats. |
| Twitch public clip | PASS | Metadata returned; 1 format. |
| Vimeo test video `56015672` | FAIL | The current web client required account login. |
| Reddit test post `6rrwyj` | FAIL | Account authentication required. |
| TikTok public post `6748451240264420610` | FAIL | The sandbox IP was blocked from that post. |

No credentials, cookies, private links, or access controls were used or bypassed. The Vimeo, Reddit, and TikTok results are **blocked/inaccessible outcomes**, not evidence that the app can or should access those posts.

### Newer desktop yt-dlp comparison

A temporary desktop installation reported version **2026.12.12**. Its metadata-only probes returned formats for the same YouTube sample (16 formats), Dailymotion (2), SoundCloud (2), and Twitch (1). Vimeo and Reddit still required login, and TikTok still blocked the sandbox IP. This comparison is evidence that extractor version/environment can change results; it is **not** evidence that ChronicTube's Android engine has that version or that the app downloads these media successfully.

### Guidance and limits

The upstream [yt-dlp supported-sites list](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md) explicitly warns that listed extractors are not guaranteed to work because sites change; trying a URL is the only reliable check. The [youtubedl-android project](https://github.com/yausername/youtubedl-android) documents the bundled yt-dlp, FFmpeg and optional aria2 integration, but library documentation is not a device test. The current wrapper release page for [0.18.1](https://github.com/yausername/youtubedl-android/releases/tag/0.18.1) is also useful when reviewing engine dependency updates.

## Format handling: verified vs. unverified

**Verified so far:** the downloader preserves arbitrary binary response bytes correctly across range merge, retry, resume, fallback, and small-file paths. The app's unit tests and code inspection cover chunk planning, format metadata mapping, and URL parsing at a basic level.

**Not verified:** there was no end-to-end test with actual MP4/WebM/audio media through ChronicTube; no player/codec validation; no separate audio+video mux; no audio extraction or transcoding; no subtitle or metadata embedding; no FFmpeg execution; and no aria2 execution. The six downloader integration cases use deterministic binary fixtures rather than real media containers. A format label/extension or yt-dlp metadata response should not be treated as proof that a resulting file is playable or that a conversion succeeded.

For a future authorized format matrix, Samplelib publishes no-license-restriction test media including multiple MP4 resolutions/codecs and MP3/WAV/FLAC variants: [sample videos](https://samplelib.com/sample-mp4.html), [sample audio](https://samplelib.com/sample-audio.html), [MP3 samples](https://samplelib.com/sample-mp3.html), and [FLAC samples](https://samplelib.com/sample-flac.html). These links are **recommended inputs only**; this run did not download them.

## Important scope gaps

- No Android device or emulator was attached. `adb devices -l` found none; Flutter listed Linux desktop only.
- No actual app UI download, Android storage/permission check, background/foreground transition, notification, pause/cancel, or app restart/resume was tested.
- No real public direct-file URL was downloaded through the app. The local fixture proves the Dart HTTP transfer code, not compatibility with every origin/CDN.
- No native Android yt-dlp/aria2/FFmpeg bridge call, format conversion, or real media playback was tested.
- The packaged-engine probes were read-only metadata attempts from Linux; site outcomes are time- and network-dependent.
- App updater/install flow is not tested end-to-end. There is a known release-signing mismatch: the public `v2.2.0` APK signer differs from the bootstrap signer. Before any higher-version in-place update release, verify the produced APK's certificate against the bootstrap; do not reuse `v2.2.0` as the update candidate.

## Next-step plan

### 1. Expand the deterministic HTTP lab

Keep the current passing tests and add controlled cases for: malformed or missing `Content-Length`; truncated connection/body; HTTP redirect; 404/416; cancellation and resumed retry; stale oversized part files; zero-byte input; and timeout/connection-reset behaviour. Check that errors leave no falsely completed output and that temporary parts are cleaned up or safely reusable. Add assertions for progress and task status where the production coordinator can be isolated without platform channels.

### 2. Run a real Android smoke test

Provide/attach an Android device or emulator with network access. Install a test build that has a signing key suitable for that device (or use a separate test application ID); record Android version, ABI, app build, and native engine version. Test one clearly public, authorized sample URL per intended service, beginning with metadata-only inspection, then a small download, then a larger one if permitted. Record URL/site, date, engine version, selected format ID, result, HTTP/extractor error, file length, and SHA-256. Do not use login-required, private, paywalled, or DRM-protected media as support tests.

### 3. Execute a real-media format matrix

Using the public test media linked above, exercise at least: small MP4 single-stream; larger MP4 byte-range transfer if the origin supports it; WebM; audio-only MP3/WAV/FLAC direct files; and app-supported extractor choices for muxed video/audio and audio-only output. Verify signatures/containers and playback on-device; where transcoding/muxing is expected, independently inspect the output and logs. Check subtitle and metadata options separately. Do not call a container rename a conversion.

### 4. Test service-specific extractor coverage responsibly

Use only sample URLs that the owner has confirmed are public and authorized. For each site, first record metadata extraction, then attempt a small format only when access is public and terms permit. Record blocked/auth-required cases as **not verified**, not as app defects or supported services. Repeat tests after yt-dlp updates because extractor coverage changes.

### 5. Resolve release signing before update acceptance

For a future higher-version release, inspect the generated APK's package, version code, and signer fingerprint before publishing. Then install the bootstrap and test the update on Android without uninstalling; only claim in-place updates work after that test. Keep signing secrets private and out of source control.

## Final status

**Complete:** local HTTP test fixture and six downloader integration cases; the full Flutter suite passes; static analysis has no errors.
**Partially explored:** yt-dlp metadata extraction on Linux using both packaged and newer desktop scripts, with explicit per-site failures recorded.
**Not yet established:** production Android download support across sites, end-to-end format conversion/playability, real-world network reliability, or GitHub Release in-app update success.
