import "package:chronictube/services/app_update_service.dart";
import "package:flutter_test/flutter_test.dart";

void main() {
  group("AppUpdateInfo", () {
    test("uses monotonic Android versionCode, not version-name string order",
        () {
      const installed = InstalledAppInfo(
        packageName: "com.almuarif17.chronictube",
        versionName: "2.9.0",
        versionCode: 8,
        supportedAbis: ["arm64-v8a"],
      );
      final newer = AppUpdateInfo(
        packageName: "com.almuarif17.chronictube",
        version: "2.10.0",
        versionCode: 9,
        tag: "v2.10.0",
        notes: "Fixes",
        apkName: "ChronicTube-2.10.0-arm64-v8a.apk",
        abi: "arm64-v8a",
        apkUrl:
            "https://github.com/Almuarif17/ChronicTube/releases/download/v2.10.0/app.apk",
        sha256: List.filled(64, "a").join(),
        sizeBytes: 1234,
      );
      expect(newer.isNewerThan(installed), isTrue);
    });

    test("does not offer equal or lower version codes", () {
      const installed = InstalledAppInfo(
        packageName: "com.almuarif17.chronictube",
        versionName: "2.2.0",
        versionCode: 2,
        supportedAbis: ["arm64-v8a"],
      );
      expect(_update(2).isNewerThan(installed), isFalse);
      expect(_update(1).isNewerThan(installed), isFalse);
    });
  });
}

AppUpdateInfo _update(int build) => AppUpdateInfo(
      packageName: "com.almuarif17.chronictube",
      version: "2.2.0",
      versionCode: build,
      tag: "v2.2.0",
      notes: "",
      apkName: "ChronicTube-2.2.0-arm64-v8a.apk",
      abi: "arm64-v8a",
      apkUrl:
          "https://github.com/Almuarif17/ChronicTube/releases/download/v2.2.0/app.apk",
      sha256: List.filled(64, "b").join(),
      sizeBytes: 987,
    );
