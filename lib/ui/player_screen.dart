import "dart:io";
import "package:flutter/material.dart";
import "package:provider/provider.dart";
import "package:video_player/video_player.dart";
import "../domain/models.dart";
import "../services/chunk_planner.dart";
import "../state/app_controller.dart";

class PlayerScreen extends StatefulWidget {
  const PlayerScreen({super.key});

  @override
  State<PlayerScreen> createState() => _PlayerScreenState();
}

class _PlayerScreenState extends State<PlayerScreen> {
  VideoPlayerController? _videoCtrl;
  String? _loadedPath;
  String? _playerError;

  @override
  void dispose() {
    _videoCtrl?.dispose();
    super.dispose();
  }

  Future<void> _syncVideo(MediaItem? item) async {
    if (item == null || item.path == _loadedPath) return;
    _loadedPath = item.path;
    _playerError = null;
    await _videoCtrl?.dispose();
    _videoCtrl = null;

    final file = File(item.path);
    if (!file.existsSync()) {
      if (mounted) {
        setState(() => _playerError = "Local media file not found on device.");
      }
      return;
    }

    try {
      final ctrl = VideoPlayerController.file(file);
      await ctrl.initialize();
      if (!mounted) {
        await ctrl.dispose();
        return;
      }
      setState(() => _videoCtrl = ctrl);
    } catch (e) {
      if (mounted) {
        setState(() => _playerError = "Playback format error: $e");
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AppController>();
    final pack = controller.activeLookPack;
    final items = controller.visibleLibraryItems;
    final selected = controller.selectedMediaItem;

    if (selected != null && !selected.vaultLocked && selected.path != _loadedPath) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _syncVideo(selected));
    }

    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 18, 16, 24),
        children: [
          const Text(
            "Player & Library",
            style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 14),
          Card(
            clipBehavior: Clip.antiAlias,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                AspectRatio(
                  aspectRatio: 16 / 9,
                  child: Container(
                    color: Colors.black,
                    child: _videoCtrl != null && _videoCtrl!.value.isInitialized
                        ? Stack(
                            alignment: Alignment.center,
                            children: [
                              VideoPlayer(_videoCtrl!),
                              IconButton(
                                iconSize: 48,
                                color: Colors.white.withOpacity(0.85),
                                icon: Icon(
                                  _videoCtrl!.value.isPlaying
                                      ? Icons.pause_circle_filled
                                      : Icons.play_circle_filled,
                                ),
                                onPressed: () {
                                  setState(() {
                                    if (_videoCtrl!.value.isPlaying) {
                                      _videoCtrl!.pause();
                                    } else {
                                      _videoCtrl!.play();
                                    }
                                  });
                                },
                              ),
                            ],
                          )
                        : Center(
                            child: Padding(
                              padding: const EdgeInsets.all(20),
                              child: Text(
                                _playerError ??
                                    (selected == null
                                        ? "Select a downloaded file below to play."
                                        : "Loading player..."),
                                textAlign: TextAlign.center,
                                style: const TextStyle(color: Color(0xFF94A3B8), fontSize: 13),
                              ),
                            ),
                          ),
                  ),
                ),
                if (selected != null && !selected.vaultLocked)
                  Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          selected.title,
                          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          "${selected.format} • ${ChunkPlanner.formatBytes(selected.sizeBytes)}"
                          "${selected.aiCategory != null ? " • ${selected.aiCategory}" : ""}",
                          style: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                        ),
                        if (selected.summary.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          for (final line in selected.summary)
                            Text("• $line", style: const TextStyle(fontSize: 12, color: Color(0xFFCBD5E1))),
                        ],
                        if (controller.aiOrganizerError != null) ...[
                          const SizedBox(height: 6),
                          Text(
                            controller.aiOrganizerError!,
                            style: const TextStyle(fontSize: 11, color: Color(0xFFF87171)),
                          ),
                        ],
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                side: BorderSide(color: pack.border),
                                foregroundColor: const Color(0xFFE2E8F0),
                                visualDensity: VisualDensity.compact,
                              ),
                              onPressed: controller.organizingMedia
                                  ? null
                                  : () => controller.organizeMediaWithAi(selected),
                              icon: const Icon(Icons.auto_awesome_outlined, size: 16),
                              label: Text(
                                controller.organizingMedia ? "Organizing..." : "AI Organize",
                                style: const TextStyle(fontSize: 12),
                              ),
                            ),
                            const SizedBox(width: 8),
                            OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                side: BorderSide(color: pack.border),
                                foregroundColor: const Color(0xFFE2E8F0),
                                visualDensity: VisualDensity.compact,
                              ),
                              onPressed: () => controller.toggleVaultLock(selected),
                              icon: const Icon(Icons.lock_outline, size: 16),
                              label: const Text("Move to Vault", style: TextStyle(fontSize: 12)),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          Row(
            children: [
              const Text("Saved Library", style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
              const SizedBox(width: 8),
              Text("${items.length}", style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
            ],
          ),
          const SizedBox(height: 10),
          if (items.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(20),
                child: Text(
                  "No unlocked media files saved yet.",
                  style: TextStyle(color: Color(0xFF94A3B8), fontSize: 13),
                ),
              ),
            )
          else
            ...items.map(
              (item) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    onTap: () => controller.selectMediaForPlayback(item),
                    leading: Icon(
                      selected?.id == item.id ? Icons.play_arrow_rounded : Icons.movie_outlined,
                      color: selected?.id == item.id ? pack.accent : const Color(0xFF94A3B8),
                    ),
                    title: Text(item.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text(
                      "${item.format} • ${ChunkPlanner.formatBytes(item.sizeBytes)}"
                      "${item.aiCategory != null ? " • ${item.aiCategory}" : ""}",
                      style: const TextStyle(fontSize: 11),
                    ),
                    trailing: IconButton(
                      icon: const Icon(Icons.delete_outline, size: 18),
                      onPressed: () => controller.deleteMediaItem(item.id),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
