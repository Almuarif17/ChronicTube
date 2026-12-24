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
    final scheme = Theme.of(context).colorScheme;
    final entry = widget.entry;
    final canChunk = entry.sourceType == SourceType.direct &&
        entry.acceptRanges &&
        entry.totalBytes >= ChunkPlanner.chunkThresholdBytes;

    return Container(
      decoration: BoxDecoration(
        color: scheme.surface,
        borderRadius:
            BorderRadius.vertical(top: Radius.circular(pack.cornerRadius + 6)),
        border: Border(top: BorderSide(color: scheme.outline)),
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
                color: scheme.outlineVariant,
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
                  color: scheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(color: scheme.outline),
                ),
                child: Text(
                  entry.platform.toUpperCase(),
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.6,
                        color: scheme.onSurfaceVariant,
                      ),
                ),
              ),
              const SizedBox(width: 8),
              if (entry.totalBytes > 0)
                Text(
                  ChunkPlanner.formatBytes(entry.totalBytes),
                  style: Theme.of(context)
                      .textTheme
                      .bodySmall
                      ?.copyWith(color: scheme.onSurfaceVariant),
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
            style: Theme.of(context)
                .textTheme
                .bodySmall
                ?.copyWith(color: scheme.onSurfaceVariant),
          ),
          const SizedBox(height: 16),
          Text(
            "Select format",
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  color: scheme.onSurface,
                  fontWeight: FontWeight.w700,
                ),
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
                    padding: const EdgeInsets.symmetric(
                        horizontal: 12, vertical: 10),
                    decoration: BoxDecoration(
                      color: active
                          ? pack.accent.withOpacity(0.14)
                          : scheme.surfaceContainerHighest,
                      borderRadius: BorderRadius.circular(pack.cornerRadius),
                      border: Border.all(
                          color: active ? pack.accent : scheme.outline),
                    ),
                    child: Row(
                      children: [
                        Icon(
                          active
                              ? Icons.radio_button_checked
                              : Icons.radio_button_off,
                          size: 18,
                          color: active ? pack.accent : scheme.onSurfaceVariant,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(f.label,
                                  style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w500)),
                              Text(
                                "${f.ext.toUpperCase()} • ${f.resolution}",
                                style: Theme.of(context)
                                    .textTheme
                                    .bodySmall
                                    ?.copyWith(color: scheme.onSurfaceVariant),
                              ),
                            ],
                          ),
                        ),
                        if (f.filesizeBytes > 0)
                          Text(
                            ChunkPlanner.formatBytes(f.filesizeBytes),
                            style: Theme.of(context)
                                .textTheme
                                .bodySmall
                                ?.copyWith(color: scheme.onSurface),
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
                Text(
                  "Parallel chunks",
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        color: scheme.onSurface,
                        fontWeight: FontWeight.w700,
                      ),
                ),
                Text(
                  "${_threads}x threads",
                  style: Theme.of(context)
                      .textTheme
                      .bodySmall
                      ?.copyWith(color: scheme.onSurfaceVariant),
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
                foregroundColor: scheme.onPrimary,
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
              label: const Text("Start Download",
                  style: TextStyle(fontWeight: FontWeight.w600)),
            ),
          ),
        ],
      ),
    );
  }
}
