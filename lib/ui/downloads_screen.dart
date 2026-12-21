import "package:flutter/material.dart";
import "package:provider/provider.dart";
import "../domain/models.dart";
import "../services/chunk_planner.dart";
import "../state/app_controller.dart";

class DownloadsScreen extends StatelessWidget {
  const DownloadsScreen({super.key});

  Future<void> _showBatchDialog(BuildContext context, AppController controller) async {
    final textCtrl = TextEditingController();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: controller.activeLookPack.surface,
        title: const Text("Batch Queue URLs"),
        content: TextField(
          controller: textCtrl,
          maxLines: 6,
          decoration: const InputDecoration(
            hintText: "Paste one URL per line (unlimited)...",
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text("Cancel")),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: controller.activeLookPack.accent),
            onPressed: () {
              final raw = textCtrl.text;
              Navigator.of(ctx).pop();
              controller.enqueueBatchUrls(raw);
            },
            child: const Text("Queue All"),
          ),
        ],
      ),
    );
  }

  String _strategyLabel(DownloadTask task) {
    switch (task.strategy) {
      case DownloadStrategy.socialBridge:
        return "yt-dlp / aria2c";
      case DownloadStrategy.chunked:
        return "${task.threads}x Byte-Range";
      case DownloadStrategy.singleStream:
        return "Single Stream";
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AppController>();
    final pack = controller.activeLookPack;
    final tasks = controller.tasks;

    return SafeArea(
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 18, 16, 12),
            child: Row(
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      "Downloads",
                      style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
                    ),
                    Text(
                      "${tasks.length} items • Unlimited queue",
                      style: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                    ),
                  ],
                ),
                const Spacer(),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    side: BorderSide(color: pack.border),
                    foregroundColor: const Color(0xFFE2E8F0),
                    visualDensity: VisualDensity.compact,
                  ),
                  onPressed: () => _showBatchDialog(context, controller),
                  icon: const Icon(Icons.playlist_add, size: 18),
                  label: const Text("Batch", style: TextStyle(fontSize: 12)),
                ),
              ],
            ),
          ),
          Expanded(
            child: tasks.isEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(32),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.download_for_offline_outlined, size: 48, color: pack.border),
                          const SizedBox(height: 12),
                          const Text(
                            "Queue is empty",
                            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            "Copy a link, share from another app, or use Batch import to start downloading.",
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 13, color: Color(0xFF94A3B8)),
                          ),
                        ],
                      ),
                    ),
                  )
                : ListView.separated(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    itemCount: tasks.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (_, index) {
                      final task = tasks[index];
                      final isActive = task.status == TaskStatus.downloading || task.status == TaskStatus.queued;
                      final isFailed = task.status == TaskStatus.failed;
                      final isDone = task.status == TaskStatus.completed;

                      return Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      task.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Text(
                                    task.status.name.toUpperCase(),
                                    style: TextStyle(
                                      fontSize: 10,
                                      fontWeight: FontWeight.w700,
                                      color: isFailed
                                          ? const Color(0xFFEF4444)
                                          : isDone
                                              ? const Color(0xFF10B981)
                                              : pack.accent,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(
                                "${task.formatLabel} • ${_strategyLabel(task)}",
                                style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8)),
                              ),
                              const SizedBox(height: 10),
                              ClipRRect(
                                borderRadius: BorderRadius.circular(3),
                                child: LinearProgressIndicator(
                                  value: isDone ? 1.0 : task.progress,
                                  minHeight: 6,
                                  backgroundColor: pack.surfaceAlt,
                                  color: isFailed ? const Color(0xFFEF4444) : pack.accent,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Row(
                                children: [
                                  Text(
                                    task.totalBytes == 100 && task.strategy == DownloadStrategy.socialBridge
                                        ? "${(task.progress * 100).toStringAsFixed(0)}%"
                                        : "${ChunkPlanner.formatBytes(task.downloadedBytes)} / ${task.totalBytes > 0 ? ChunkPlanner.formatBytes(task.totalBytes) : "--"}",
                                    style: const TextStyle(fontSize: 11, color: Color(0xFFCBD5E1)),
                                  ),
                                  if (task.speedBytesPerSec > 0) ...[
                                    const Text(" • ", style: TextStyle(color: Color(0xFF64748B))),
                                    Text(
                                      "${ChunkPlanner.formatBytes(task.speedBytesPerSec.round())}/s",
                                      style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8)),
                                    ),
                                  ],
                                  if (task.etaSeconds > 0 && isActive) ...[
                                    const Text(" • ", style: TextStyle(color: Color(0xFF64748B))),
                                    Text(
                                      "ETA ${task.etaSeconds}s",
                                      style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8)),
                                    ),
                                  ],
                                  const Spacer(),
                                  if (isActive)
                                    IconButton(
                                      tooltip: "Pause",
                                      visualDensity: VisualDensity.compact,
                                      onPressed: () => controller.pauseTask(task),
                                      icon: const Icon(Icons.pause_rounded, size: 18),
                                    )
                                  else if (!isDone)
                                    IconButton(
                                      tooltip: "Resume / Retry",
                                      visualDensity: VisualDensity.compact,
                                      onPressed: () => controller.resumeOrRetryTask(task),
                                      icon: const Icon(Icons.refresh_rounded, size: 18),
                                    ),
                                  IconButton(
                                    tooltip: "Remove",
                                    visualDensity: VisualDensity.compact,
                                    onPressed: () => controller.removeTask(task.id),
                                    icon: const Icon(Icons.close_rounded, size: 18),
                                  ),
                                ],
                              ),
                              if (task.errorMessage != null) ...[
                                const SizedBox(height: 6),
                                Text(
                                  "${task.errorCode ?? "ERROR"}: ${task.errorMessage}",
                                  style: const TextStyle(fontSize: 11, color: Color(0xFFF87171)),
                                ),
                              ],
                              if (task.sha256Checksum != null && isDone) ...[
                                const SizedBox(height: 6),
                                Text(
                                  "SHA-256: ${task.sha256Checksum!.substring(0, 16)}…",
                                  style: const TextStyle(fontSize: 10, color: Color(0xFF64748B)),
                                ),
                              ],
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
