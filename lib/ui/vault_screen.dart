import "package:flutter/material.dart";
import "package:provider/provider.dart";
import "../services/chunk_planner.dart";
import "../state/app_controller.dart";

class VaultScreen extends StatefulWidget {
  const VaultScreen({super.key});

  @override
  State<VaultScreen> createState() => _VaultScreenState();
}

class _VaultScreenState extends State<VaultScreen> {
  String _pin = "";
  String? _error;

  void _onDigit(AppController controller, String d) {
    if (_pin.length >= 4) return;
    setState(() {
      _pin += d;
      _error = null;
    });
    if (_pin.length == 4) {
      final ok = controller.submitVaultPin(_pin);
      if (!ok) {
        setState(() {
          _error = "Incorrect PIN.";
          _pin = "";
        });
      } else {
        setState(() => _pin = "");
      }
    }
  }

  void _onBackspace() {
    if (_pin.isEmpty) return;
    setState(() => _pin = _pin.substring(0, _pin.length - 1));
  }

  Future<void> _showPinSettingsDialog(AppController controller) async {
    final realCtrl = TextEditingController();
    final decoyCtrl = TextEditingController();
    String? err;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => AlertDialog(
          backgroundColor: controller.activeLookPack.surface,
          title: const Text("Update Vault PINs"),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: realCtrl,
                maxLength: 4,
                keyboardType: TextInputType.number,
                obscureText: true,
                decoration: const InputDecoration(labelText: "Primary 4-digit PIN"),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: decoyCtrl,
                maxLength: 4,
                keyboardType: TextInputType.number,
                obscureText: true,
                decoration: const InputDecoration(labelText: "Decoy 4-digit PIN (empty view)"),
              ),
              if (err != null)
                Text(err!, style: const TextStyle(color: Color(0xFFF87171), fontSize: 12)),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text("Cancel")),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: controller.activeLookPack.accent),
              onPressed: () async {
                final ok = await controller.updateVaultPins(
                  realPin: realCtrl.text.trim(),
                  decoyPin: decoyCtrl.text.trim(),
                );
                if (!ok) {
                  setModalState(() => err = "Both PINs must be 4 digits and different.");
                  return;
                }
                if (ctx.mounted) Navigator.of(ctx).pop();
              },
              child: const Text("Save"),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AppController>();
    final pack = controller.activeLookPack;

    if (!controller.vaultUnlocked) {
      return SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 320),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.lock_outline, size: 42, color: pack.accent),
                  const SizedBox(height: 12),
                  const Text("Private Vault", style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 4),
                  const Text(
                    "Enter your 4-digit PIN to view locked files.",
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                  ),
                  const SizedBox(height: 20),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(
                      4,
                      (i) => Container(
                        width: 14,
                        height: 14,
                        margin: const EdgeInsets.symmetric(horizontal: 10),
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: i < _pin.length ? pack.accent : Colors.transparent,
                          border: Border.all(color: i < _pin.length ? pack.accent : pack.border, width: 1.5),
                        ),
                      ),
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 10),
                    Text(_error!, style: const TextStyle(color: Color(0xFFF87171), fontSize: 12)),
                  ],
                  const SizedBox(height: 24),
                  GridView.count(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    crossAxisCount: 3,
                    mainAxisSpacing: 10,
                    crossAxisSpacing: 10,
                    childAspectRatio: 1.35,
                    children: [
                      ...["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(
                        (d) => OutlinedButton(
                          style: OutlinedButton.styleFrom(
                            side: BorderSide(color: pack.border),
                            backgroundColor: pack.surface,
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(pack.cornerRadius)),
                          ),
                          onPressed: () => _onDigit(controller, d),
                          child: Text(d, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w500)),
                        ),
                      ),
                      const SizedBox.shrink(),
                      OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          side: BorderSide(color: pack.border),
                          backgroundColor: pack.surface,
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(pack.cornerRadius)),
                        ),
                        onPressed: () => _onDigit(controller, "0"),
                        child: const Text("0", style: TextStyle(fontSize: 20, fontWeight: FontWeight.w500)),
                      ),
                      IconButton(
                        onPressed: _onBackspace,
                        icon: const Icon(Icons.backspace_outlined),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    final lockedItems = controller.vaultLockedItems;

    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 18, 16, 24),
        children: [
          Row(
            children: [
              const Text("Private Vault", style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700)),
              const Spacer(),
              IconButton(
                tooltip: "PIN Settings",
                onPressed: () => _showPinSettingsDialog(controller),
                icon: const Icon(Icons.key_outlined),
              ),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  side: BorderSide(color: pack.border),
                  foregroundColor: const Color(0xFFE2E8F0),
                  visualDensity: VisualDensity.compact,
                ),
                onPressed: controller.lockVault,
                icon: const Icon(Icons.lock, size: 16),
                label: const Text("Lock", style: TextStyle(fontSize: 12)),
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (lockedItems.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Text(
                  "No private items stored here.",
                  style: TextStyle(color: Color(0xFF94A3B8), fontSize: 13),
                ),
              ),
            )
          else
            ...lockedItems.map(
              (item) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    leading: const Icon(Icons.lock_outline),
                    title: Text(item.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text(
                      "${item.format} • ${ChunkPlanner.formatBytes(item.sizeBytes)}",
                      style: const TextStyle(fontSize: 11),
                    ),
                    trailing: TextButton(
                      onPressed: () => controller.toggleVaultLock(item),
                      child: const Text("Restore"),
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
