package com.almuarif17.chronictube

import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.security.MessageDigest
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private val methodChannelName = "com.almuarif17.chronictube/engine"
    private val eventChannelName = "com.almuarif17.chronictube/engine_events"
    private val shareChannelName = "com.almuarif17.chronictube/share_intent"
    private val updateChannelName = "com.almuarif17.chronictube/app_update"
    private var shareChannel: MethodChannel? = null
    private var pendingSharedText: String? = null
    private var shareListenerReady = false

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val handler = EngineBridgeHandler(applicationContext)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, methodChannelName)
            .setMethodCallHandler(handler)
        EventChannel(flutterEngine.dartExecutor.binaryMessenger, eventChannelName)
            .setStreamHandler(handler)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, updateChannelName)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "installedInfo" -> result.success(mapOf(
                        "packageName" to packageName,
                        "versionName" to (packageManager.getPackageInfo(packageName, 0).versionName ?: ""),
                        "versionCode" to packageVersionCode(packageManager.getPackageInfo(packageName, 0)),
                        "supportedAbis" to Build.SUPPORTED_ABIS.toList()
                    ))
                    "installApk" -> {
                        val path = call.argument<String>("path")
                        if (path.isNullOrBlank()) {
                            result.error("INVALID_PATH", "APK path is empty.", null)
                        } else {
                            try {
                                result.success(installVerifiedApk(path))
                            } catch (e: Exception) {
                                result.error("INSTALL_ERROR", e.message ?: "Unable to start Android installer.", null)
                            }
                        }
                    }
                    else -> result.notImplemented()
                }
            }

        shareChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, shareChannelName)
        shareChannel?.setMethodCallHandler { call, result ->
            when (call.method) {
                "registerShareListener" -> {
                    shareListenerReady = true
                    val initialText = pendingSharedText
                    pendingSharedText = null
                    result.success(initialText)
                }
                else -> result.notImplemented()
            }
        }

        // Save the cold-start share. Dart registers its handler only after the
        // Flutter isolate starts, so invoking it here would race and lose it.
        extractSharedText(intent)?.let { pendingSharedText = it }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val sharedText = extractSharedText(intent) ?: return
        if (shareListenerReady) {
            shareChannel?.invokeMethod("onSharedUrl", sharedText)
        } else {
            pendingSharedText = sharedText
        }
    }

    private fun installVerifiedApk(path: String): String {
        val apk = File(path)
        require(apk.isFile && apk.length() > 0L) { "Downloaded APK is missing or empty." }
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            @Suppress("DEPRECATION")
            PackageManager.GET_SIGNATURES
        }
        val candidate = packageManager.getPackageArchiveInfo(apk.absolutePath, flags)
            ?: throw IllegalArgumentException("File is not a valid Android APK.")
        require(candidate.packageName == packageName) { "APK package does not match the installed ChronicTube app." }
        val installed = packageManager.getPackageInfo(packageName, flags)
        require(packageVersionCode(candidate) > packageVersionCode(installed)) {
            "This release is not newer than the installed version."
        }
        require(signingCertificateDigests(candidate) == signingCertificateDigests(installed)) {
            "APK signing certificate differs from the installed app; update rejected."
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            val settingsIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:$packageName")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(settingsIntent)
            return "permission_required"
        }

        val contentUri = FileProvider.getUriForFile(
            this,
            "$packageName.fileprovider",
            apk
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(installIntent)
        return "installer_started"
    }

    private fun packageVersionCode(info: PackageInfo): Long =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else info.versionCode.toLong()

    private fun signingCertificateDigests(info: PackageInfo): Set<String> {
        val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            info.signingInfo?.apkContentsSigners?.toList().orEmpty()
        } else {
            @Suppress("DEPRECATION")
            info.signatures?.toList().orEmpty()
        }
        require(signatures.isNotEmpty()) { "Could not read APK signing certificate." }
        return signatures.map { signature ->
            MessageDigest.getInstance("SHA-256").digest(signature.toByteArray())
                .joinToString("") { byte -> "%02x".format(byte) }
        }.toSet()
    }

    private fun extractSharedText(intent: Intent?): String? {
        if (intent?.action != Intent.ACTION_SEND) return null
        val mimeType = intent.type.orEmpty()
        val extraText = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        if (mimeType.isNotEmpty() && !mimeType.startsWith("text/") && extraText.isNullOrBlank()) {
            return null
        }

        val pieces = mutableListOf<String>()
        if (!extraText.isNullOrBlank()) pieces += extraText
        intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.toString()
            ?.takeIf { it.isNotBlank() }
            ?.let(pieces::add)
        intent.clipData?.let { clip ->
            for (index in 0 until clip.itemCount) {
                val item = clip.getItemAt(index)
                item.text?.toString()?.takeIf { it.isNotBlank() }?.let(pieces::add)
                item.uri?.toString()?.takeIf { it.isNotBlank() }?.let(pieces::add)
            }
        }
        return pieces.distinct().joinToString("\n").takeIf { it.isNotBlank() }
    }
}
