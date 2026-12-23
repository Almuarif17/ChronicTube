import "package:flutter/material.dart";
import "package:provider/provider.dart";
import "state/app_controller.dart";
import "ui/app_shell.dart";

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final controller = await AppController.bootstrap();
  runApp(
    ChangeNotifierProvider<AppController>.value(
      value: controller,
      child: const ChronicTubeApp(),
    ),
  );
}

class ChronicTubeApp extends StatelessWidget {
  const ChronicTubeApp({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AppController>();
    return MaterialApp(
      title: "ChronicTube",
      debugShowCheckedModeBanner: false,
      theme: controller.themeFor(Brightness.light),
      darkTheme: controller.themeFor(Brightness.dark),
      themeMode: controller.materialThemeMode,
      home: const AppShell(),
    );
  }
}
