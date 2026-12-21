import "package:flutter/material.dart";
import "../../core/theme_packs.dart";
import "../../services/app_update_service.dart";

class UpdatePreviewDialog extends StatelessWidget {
  final AppUpdateInfo update;
  final InstalledAppInfo? installed;
  final LookPack pack;
  final bool downloading;
  final double downloadProgress;
  final bool hasDownloadedApk;
  final String? statusMessage;
  final VoidCallback onInstall;
  final VoidCallback onDismiss;

  const UpdatePreviewDialog({
    super.key,
    required this.update,
    required this.installed,
    required this.pack,
    required this.downloading,
    required this.downloadProgress,
    required this.hasDownloadedApk,
    required this.statusMessage,
    required this.onInstall,
    required this.onDismiss,
  });

  @override
  Widget build(BuildContext context) {
    final versionNow = installed?.versionName ?? "Unknown";
    final currentCode = installed?.versionCode;
    final releaseSize = update.sizeBytes > 0
        ? " • ${(update.sizeBytes / (1024 * 1024)).toStringAsFixed(1)} MB"
        : "";
    final progress = downloadProgress.clamp(0.0, 1.0);
    final buttonText = downloading
        ? "Downloading ${(progress * 100).round()}%"
        : hasDownloadedApk
            ? "Continue install"
            : "Download & install";

    return Dialog(
      backgroundColor: pack.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(pack.cornerRadius + 2),
        side: BorderSide(color: pack.border),
      ),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              Icon(Icons.system_update_alt, size: 21, color: pack.accent),
              const SizedBox(width: 10),
              const Expanded(
                child: Text("ChronicTube update available",
                    style:
                        TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              ),
            ]),
            const SizedBox(height: 10),
            Text(
              "Installed: $versionNow${currentCode == null ? "" : " (build $currentCode)"}  →  ${update.version} (build ${update.versionCode})$releaseSize",
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
            ),
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              constraints: const BoxConstraints(maxHeight: 230),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: pack.surfaceAlt,
                borderRadius: BorderRadius.circular(pack.cornerRadius),
                border: Border.all(color: pack.border),
              ),
              child: SingleChildScrollView(
                child: Text(
                  update.notes.trim().isEmpty
                      ? "Release notes were not provided."
                      : update.notes,
                  style: const TextStyle(
                      fontSize: 12, color: Color(0xFFCBD5E1), height: 1.45),
                ),
              ),
            ),
            if (downloading) ...[
              const SizedBox(height: 12),
              LinearProgressIndicator(value: progress, minHeight: 5),
            ],
            if (statusMessage?.isNotEmpty == true) ...[
              const SizedBox(height: 10),
              Text(statusMessage!,
                  style: const TextStyle(
                      fontSize: 11, color: Color(0xFF94A3B8), height: 1.35)),
            ],
            const SizedBox(height: 14),
            Row(children: [
              TextButton(
                  onPressed: downloading ? null : onDismiss,
                  child: const Text("Not now")),
              const Spacer(),
              FilledButton.icon(
                style: FilledButton.styleFrom(
                    backgroundColor: pack.accent,
                    foregroundColor: Colors.white),
                onPressed: downloading ? null : onInstall,
                icon: Icon(
                    hasDownloadedApk ? Icons.open_in_new : Icons.download,
                    size: 17),
                label: Text(buttonText),
              ),
            ]),
            const SizedBox(height: 5),
            const Text(
              "Android will show its own install confirmation. ChronicTube never installs updates silently.",
              style: TextStyle(
                  fontSize: 10, color: Color(0xFF94A3B8), height: 1.3),
            ),
          ],
        ),
      ),
    );
  }
}
