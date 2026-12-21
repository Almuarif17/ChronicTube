package com.almuarif17.chronictube

import android.app.Application
import android.util.Log
import com.yausername.aria2c.Aria2c
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class ChronicTubeApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Initialize in the background to avoid blocking Android's main thread.
        Thread({
            try {
                YoutubeDL.getInstance().init(this)
                try {
                    FFmpeg.getInstance().init(this)
                } catch (e: Throwable) {
                    Log.w(TAG, "FFmpeg initialization failed; media extraction may still work", e)
                }
                try {
                    Aria2c.getInstance().init(this)
                } catch (e: Throwable) {
                    Log.w(TAG, "aria2c initialization failed; downloads may use the default downloader", e)
                }
                isEngineReady = true
                Log.i(TAG, "ChronicTube native engine initialized.")
            } catch (e: Throwable) {
                initializationError = e.message ?: e.javaClass.simpleName
                Log.e(TAG, "Failed to initialize yt-dlp native engine", e)
            } finally {
                engineReady.countDown()
            }
        }, "chronictube-engine-init").start()
    }

    companion object {
        private const val TAG = "ChronicTubeApp"
        private val engineReady = CountDownLatch(1)

        @Volatile
        var isEngineReady: Boolean = false
            private set

        @Volatile
        private var initializationError: String? = null

        /** Wait on an IO thread before any yt-dlp call, avoiding cold-start races. */
        fun awaitEngineReady() {
            if (!engineReady.await(120, TimeUnit.SECONDS)) {
                throw IllegalStateException("Timed out waiting for the download engine to initialize.")
            }
            if (!isEngineReady) {
                throw IllegalStateException(
                    "The yt-dlp engine could not initialize: ${initializationError ?: "unknown startup error"}"
                )
            }
        }
    }
}
