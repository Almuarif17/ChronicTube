import "package:flutter/material.dart";
import "../../core/theme_packs.dart";
import "../../domain/models.dart";
import "../../services/chunk_planner.dart";

class DownloadOptionsSheet extends StatefulWidget {
  final MetadataCacheEntry entry;
  final LookPack pack;
  final int defaultThreads;
  final void Function(FormatOption format, int threads) onConfirm;

  const DownloadOptionsSheet({
    super.key,
    required this.entry,
    required this.pack,
    required this.defaultThreads,
    required this.onConfirm,
  });

  @override
  State<DownloadOptionsSheet> createState() => _DownloadOptionsSheetState();
}

class _DownloadOptionsSheetState extends State<DownloadOptionsSheet> {
  late FormatOption _selectedFormat;
  late int _threads;

  @override
  void initState() {
    super.initState();
    _selectedFormat = widget.entry.formats.first;
    _threads = widget.defaultThreads.clamp(1, 16);
  }

  @override
  Widget build(BuildContext context) {
    final pack = widget.pack;
    final entry = widget.entry;
    final canChunk = entry.sourceType == SourceType.direct &&
        entry.acceptRanges &&
        entry.totalBytes >= ChunkPlanner.chunkThresholdBytes;

    return Container(
      decoration: BoxDecoration(
        color: pack.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(pack.cornerRadius + 6)),
        border: Border(top: BorderSide(color: pack.border)),
      ),
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 16,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Center(
            child: Container(
              width: 36,
              height: 4,
              decoration: BoxDecoration(
                color: pack.border,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: pack.surfaceAlt,
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(color: pack.border),
                ),
                child: Text(
                  entry.platform.toUpperCase(),
                  style: const TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                    letterSpacing: 0.6,
                    color: Color(0xFF94A3B8),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              if (entry.totalBytes > 0)
                Text(
                  ChunkPlanner.formatBytes(entry.totalBytes),
                  style: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                ),
              const Spacer(),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close, size: 20),
                visualDensity: VisualDensity.compact,
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            entry.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 4),
          Text(
            entry.canonicalUrl,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 11, color: Color(0xFF64748B)),
          ),
          const SizedBox(height: 16),
          const Text(
            "Select format",
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFCBD5E1)),
          ),
          const SizedBox(height: 8),
          ConstrainedBox(
            constraints: const BoxConstraints(maxHeight: 220),
            child: ListView.separated(
              shrinkWrap: true,
              itemCount: entry.formats.length,
              separatorBuilder: (_, __) => const SizedBox(height: 6),
              itemBuilder: (_, index) {
                final f = entry.formats[index];
                final active = f.id == _selectedFormat.id;
                return InkWell(
                  borderRadius: BorderRadius.circular(pack.cornerRadius),
                  onTap: () => setState(() => _selectedFormat = f),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    decoration: BoxDecoration(
                      color: active ? pack.accent.withOpacity(0.14) : pack.surfaceAlt,
                      borderRadius: BorderRadius.circular(pack.cornerRadius),
                      border: Border.all(color: active ? pack.accent : pack.border),
                    ),
                    child: Row(
                      children: [
                        Icon(
                          active ? Icons.radio_button_checked : Icons.radio_button_off,
                          size: 18,
                          color: active ? pack.accent : const Color(0xFF64748B),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(f.label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
                              Text(
                                "${f.ext.toUpperCase()} • ${f.resolution}",
                                style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8)),
                              ),
                            ],
                          ),
                        ),
                        if (f.filesizeBytes > 0)
                          Text(
                            ChunkPlanner.formatBytes(f.filesizeBytes),
                            style: const TextStyle(fontSize: 12, color: Color(0xFFCBD5E1)),
                          ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
          if (canChunk) ...[
            const SizedBox(height: 14),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  "Parallel chunks",
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFCBD5E1)),
                ),
                Text(
                  "${_threads}x threads",
                  style: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                ),
              ],
            ),
            Slider(
              value: _threads.toDouble(),
              min: 1,
              max: 16,
              divisions: 15,
              activeColor: pack.accent,
              onChanged: (v) => setState(() => _threads = v.round()),
            ),
          ],
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              style: FilledButton.styleFrom(
                backgroundColor: pack.accent,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(pack.cornerRadius),
                ),
              ),
              onPressed: () {
                widget.onConfirm(_selectedFormat, _threads);
                Navigator.of(context).pop();
              },
              icon: const Icon(Icons.download_rounded, size: 18),
              label: const Text("Start Download", style: TextStyle(fontWeight: FontWeight.w600)),
            ),
          ),
        ],
      ),
    );
  }
}
