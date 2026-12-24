package com.almuarif17.chronictube

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/**
 * Native Kotlin bridge exposing MethodChannel & EventChannel for yt-dlp via youtubedl-android.
 * Handles fallback chain:
 *   1) Standard getInfo
 *   2) On EXTRACTOR_OUTDATED -> auto updateEngine(stable) -> retry once
 *   3) On FORBIDDEN (403) -> retry with Chrome TLS impersonation if available
 *   4) Mapped error codes returned cleanly to Dart
 */
class EngineBridgeHandler(private val context: Context) :
    MethodChannel.MethodCallHandler, EventChannel.StreamHandler {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mainHandler = Handler(Looper.getMainLooper())
    @Volatile
    private var eventSink: EventChannel.EventSink? = null

    override fun onListen(arguments: Any?, events: EventChannel.EventSink?) {
        eventSink = events
    }

    override fun onCancel(arguments: Any?) {
        eventSink = null
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "version" -> {
                scope.launch {
                    try {
                        ChronicTubeApp.awaitEngineReady()
                        val ver = YoutubeDL.getInstance().version(context) ?: "unknown"
                        mainHandler.post { result.success(ver) }
                    } catch (e: Throwable) {
                        mainHandler.post { result.error("VERSION_ERROR", e.message, null) }
                    }
                }
            }

            "updateEngine" -> {
                val channelArg = call.argument<String>("channel") ?: "stable"
                scope.launch {
                    try {
                        ChronicTubeApp.awaitEngineReady()
                        val channel = if (channelArg == "nightly") {
                            YoutubeDL.UpdateChannel._NIGHTLY
                        } else {
                            YoutubeDL.UpdateChannel._STABLE
                        }
                        val status = YoutubeDL.getInstance().updateYoutubeDL(context, channel)
                        val ver = YoutubeDL.getInstance().version(context) ?: "updated"
                        mainHandler.post {
                            result.success(mapOf("status" to (status?.name ?: "unknown"), "version" to ver))
                        }
                    } catch (e: Throwable) {
                        mainHandler.post { result.error("UPDATE_ERROR", e.message, null) }
                    }
                }
            }

            "getInfo" -> {
                val url = call.argument<String>("url")
                val requestId = call.argument<String>("requestId")
                    ?.takeIf { it.isNotBlank() }
                    ?: "probe-${System.currentTimeMillis()}"
                val impersonate = call.argument<Boolean>("impersonate") ?: true
                if (url.isNullOrBlank()) {
                    result.error("INVALID_URL", "URL cannot be empty.", null)
                    return
                }
                scope.launch {
                    fetchInfoWithFallback(url, impersonate, requestId, result)
                }
            }

            "download" -> {
                val taskId = call.argument<String>("taskId") ?: ""
                val url = call.argument<String>("url") ?: ""
                val formatId = call.argument<String>("formatId") ?: "best[ext=mp4]/best"
                val outputDir = call.argument<String>("outputDir") ?: context.getExternalFilesDir(null)?.absolutePath ?: ""
                val threads = (call.argument<Int>("threads") ?: 8).coerceIn(1, 16)
                val proxyUrl = call.argument<String>("proxyUrl")
                val impersonate = call.argument<Boolean>("impersonate") ?: true
                val embedMetadata = call.argument<Boolean>("embedMetadata") ?: true
                val subtitles = call.argument<Boolean>("subtitles") ?: false
                val subtitleLang = call.argument<String>("subtitleLang") ?: "en"

                if (taskId.isBlank() || url.isBlank()) {
                    result.error("INVALID_ARGS", "taskId and url are required.", null)
                    return
                }
                scope.launch {
                    runDownload(
                        taskId = taskId,
                        url = url,
                        formatId = formatId,
                        outputDir = outputDir,
                        threads = threads,
                        proxyUrl = proxyUrl,
                        impersonate = impersonate,
                        embedMetadata = embedMetadata,
                        subtitles = subtitles,
                        subtitleLang = subtitleLang,
                        result = result
                    )
                }
            }

            "cancel" -> {
                val taskId = call.argument<String>("taskId") ?: ""
                val destroyed = YoutubeDL.getInstance().destroyProcessById(taskId)
                result.success(destroyed)
            }

            else -> result.notImplemented()
        }
    }

    private fun fetchInfoWithFallback(
        url: String,
        impersonate: Boolean,
        requestId: String,
        result: MethodChannel.Result
    ) {
        try {
            ChronicTubeApp.awaitEngineReady()
            val json = executeDumpJson(url, useImpersonation = false, requestId = requestId)
            mainHandler.post { result.success(json) }
        } catch (firstErr: Throwable) {
            val code = mapErrorCode(firstErr.message.orEmpty())
            if (code == "EXTRACTOR_OUTDATED") {
                try {
                    YoutubeDL.getInstance().updateYoutubeDL(context, YoutubeDL.UpdateChannel._STABLE)
                    val retryJson = executeDumpJson(url, useImpersonation = impersonate, requestId = requestId)
                    mainHandler.post { result.success(retryJson) }
                    return
                } catch (retryErr: Throwable) {
                    val retryCode = mapErrorCode(retryErr.message.orEmpty())
                    mainHandler.post {
                        result.error(retryCode, retryErr.message ?: "The site's extractor needs an update.", null)
                    }
                    return
                }
            }
            if (code == "FORBIDDEN" && impersonate) {
                try {
                    val retryJson = executeDumpJson(url, useImpersonation = true, requestId = requestId)
                    mainHandler.post { result.success(retryJson) }
                    return
                } catch (secondErr: Throwable) {
                    val secondCode = mapErrorCode(secondErr.message.orEmpty())
                    mainHandler.post { result.error(secondCode, secondErr.message, null) }
                    return
                }
            }
            mainHandler.post { result.error(code, firstErr.message ?: "Extraction failed.", null) }
        }
    }

    private fun executeDumpJson(
        url: String,
        useImpersonation: Boolean,
        requestId: String
    ): Map<String, Any?> {
        val req = YoutubeDLRequest(url)
        req.addOption("--dump-single-json")
        req.addOption("--no-warnings")
        req.addOption("--no-playlist")
        if (useImpersonation) {
            req.addOption("--impersonate", "chrome")
        }
        val response = YoutubeDL.getInstance().execute(req, requestId)
        val root = JSONObject(response.out)
        val formatsArr = root.optJSONArray("formats") ?: JSONArray()
        val formatsList = mutableListOf<Map<String, Any?>>()
        for (i in 0 until formatsArr.length()) {
            val f = formatsArr.optJSONObject(i) ?: continue
            val ext = f.optString("ext", "").ifBlank { "media" }
            val formatId = f.optString("format_id", "")
            val resolution = f.optString("resolution", f.optString("format_note", "auto"))
            val videoCodec = f.optString("vcodec", "none")
            val audioCodec = f.optString("acodec", "none")
            val hasVideo = videoCodec.isNotBlank() && videoCodec != "none"
            val hasAudio = audioCodec.isNotBlank() && audioCodec != "none"
            if (formatId.isBlank() || (!hasVideo && !hasAudio)) continue

            val mediaKind = when {
                hasVideo && hasAudio -> "video+audio"
                hasVideo -> "video"
                else -> "audio"
            }
            val fileSize = if (f.has("filesize") && !f.isNull("filesize")) {
                f.optLong("filesize", 0L)
            } else {
                f.optLong("filesize_approx", 0L)
            }.coerceAtLeast(0L)
            val mediaLabel = when (mediaKind) {
                "audio" -> "Audio"
                "video" -> "Video"
                else -> "Video + Audio"
            }
            formatsList.add(
                mapOf(
                    "id" to formatId,
                    "ext" to ext,
                    "resolution" to resolution,
                    "filesize" to fileSize,
                    "mediaKind" to mediaKind,
                    "videoCodec" to videoCodec,
                    "audioCodec" to audioCodec,
                    "label" to "$mediaLabel • ${resolution.uppercase()} ${ext.uppercase()}"
                )
            )
        }
        return mapOf(
            "id" to root.optString("id", url.hashCode().toString()),
            "title" to root.optString("title", "Untitled Media"),
            "thumbnail" to root.optString("thumbnail", ""),
            "duration" to root.optInt("duration", 0),
            "extractor" to root.optString("extractor", "universal"),
            "webpageUrl" to root.optString("webpage_url", url),
            "formats" to formatsList.takeLast(20).reversed()
        )
    }

    private fun runDownload(
        taskId: String,
        url: String,
        formatId: String,
        outputDir: String,
        threads: Int,
        proxyUrl: String?,
        impersonate: Boolean,
        embedMetadata: Boolean,
        subtitles: Boolean,
        subtitleLang: String,
        result: MethodChannel.Result
    ) {
        try {
            ChronicTubeApp.awaitEngineReady()
            val req = YoutubeDLRequest(url)
            req.addOption("-f", formatId)
            req.addOption("-o", "$outputDir/%(title).80s [%(id)s].%(ext)s")
            req.addOption("--newline")
            if (impersonate) {
                req.addOption("--impersonate", "chrome")
            }
            if (!proxyUrl.isNullOrBlank()) {
                req.addOption("--proxy", proxyUrl)
            }
            if (embedMetadata) {
                req.addOption("--add-metadata")
            }
            if (subtitles) {
                req.addOption("--write-sub")
                req.addOption("--sub-lang", subtitleLang)
            }
            req.addOption("--downloader", "libaria2c.so")
            // Aria2 is already bundled in the native engine. Honor the user's
            // bounded thread preference for compatible direct downloads.
            val safeThreads = threads.coerceIn(1, 16)
            req.addOption("--downloader-args", "aria2c:-x $safeThreads -s $safeThreads -k 1M")

            YoutubeDL.getInstance().execute(req, taskId) { progress, etaSeconds, line ->
                mainHandler.post {
                    eventSink?.success(
                        mapOf(
                            "taskId" to taskId,
                            "progress" to progress.toDouble(),
                            "etaSeconds" to etaSeconds,
                            "line" to line
                        )
                    )
                }
            }
            mainHandler.post {
                result.success(mapOf("ok" to true, "taskId" to taskId, "outputDir" to outputDir))
            }
        } catch (e: Throwable) {
            val code = mapErrorCode(e.message.orEmpty())
            mainHandler.post { result.error(code, e.message ?: "Download failed.", null) }
        }
    }

    private fun mapErrorCode(message: String): String {
        val m = message.lowercase()
        return when {
            m.contains("unable to extract") || m.contains("rehydration") -> "EXTRACTOR_OUTDATED"
            m.contains("login") || m.contains("sign in") || m.contains("authentication required") -> "AUTH_REQUIRED"
            m.contains("ip address is blocked") || m.contains("blocked from accessing") || m.contains("rate limit") -> "ACCESS_BLOCKED"
            m.contains("no video formats") || m.contains("no formats found") -> "NO_FORMATS"
            m.contains("http error 403") || m.contains("forbidden") -> "FORBIDDEN"
            m.contains("http error 451") || m.contains("geo") || m.contains("not available in your country") -> "GEO_BLOCKED"
            m.contains("private video") || m.contains("removed") || m.contains("unavailable") -> "PRIVATE"
            else -> "NETWORK"
        }
    }
}
