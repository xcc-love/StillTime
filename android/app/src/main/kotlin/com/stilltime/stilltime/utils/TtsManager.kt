package com.stilltime.stilltime.utils

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.os.Handler
import android.os.Looper
import io.flutter.plugin.common.MethodChannel
import java.util.Locale
import java.util.UUID

/**
 * 原生 Android TextToSpeech 朗读管理器（替代第三方 flutter_tts 插件）
 * 支持播报完成后回调 MethodChannel.Result，确保单词朗读完毕后再恢复自动切换倒计时
 */
class TtsManager(context: Context) : TextToSpeech.OnInitListener {

    private var tts: TextToSpeech? = TextToSpeech(context.applicationContext, this)
    private var isReady = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private var pendingUtteranceId: String? = null
    private var pendingResult: MethodChannel.Result? = null
    private var queuedText: String? = null

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            tts?.language = Locale.US
            tts?.setSpeechRate(0.92f)
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {}

                override fun onDone(utteranceId: String?) {
                    finishPending(utteranceId)
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    finishPending(utteranceId)
                }

                override fun onError(utteranceId: String?, errorCode: Int) {
                    finishPending(utteranceId)
                }
            })
            isReady = true
            val text = queuedText
            queuedText = null
            if (!text.isNullOrEmpty()) {
                speakNow(text)
            }
        } else {
            finishPending(pendingUtteranceId)
        }
    }

    fun speak(text: String, result: MethodChannel.Result) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) {
            result.success(null)
            return
        }
        // 取消上一次未完成的回调，避免 MethodChannel.Result 挂起
        finishPending(pendingUtteranceId)
        pendingResult = result
        if (!isReady) {
            queuedText = trimmed
            return
        }
        speakNow(trimmed)
    }

    private fun speakNow(text: String) {
        val utteranceId = UUID.randomUUID().toString()
        pendingUtteranceId = utteranceId
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
    }

    fun stop() {
        queuedText = null
        tts?.stop()
        finishPending(pendingUtteranceId)
    }

    fun shutdown() {
        stop()
        tts?.shutdown()
        tts = null
    }

    private fun finishPending(utteranceId: String?) {
        mainHandler.post {
            if (utteranceId == null || utteranceId == pendingUtteranceId) {
                val res = pendingResult
                pendingResult = null
                pendingUtteranceId = null
                res?.success(null)
            }
        }
    }
}
