package com.stilltime.stilltime.utils

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import io.flutter.plugin.common.MethodChannel
import java.util.Locale
import java.util.UUID

/**
 * 原生 Android TextToSpeech 朗读管理器
 * 支持 en-US（英语单词卡）与 zh-CN（AI 伴侣中文语音提醒）
 */
class TtsManager(context: Context) : TextToSpeech.OnInitListener {

    private var tts: TextToSpeech? = TextToSpeech(context.applicationContext, this)
    private var isReady = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private var pendingUtteranceId: String? = null
    private var pendingResult: MethodChannel.Result? = null
    private var queuedText: String? = null
    private var queuedLang: String = "en-US"

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            tts?.language = Locale.US
            tts?.setSpeechRate(0.95f)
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
            val lang = queuedLang
            queuedText = null
            if (!text.isNullOrEmpty()) {
                speakNow(text, lang)
            }
        } else {
            finishPending(pendingUtteranceId)
        }
    }

    fun speak(text: String, lang: String = "en-US", result: MethodChannel.Result) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) {
            result.success(null)
            return
        }
        finishPending(pendingUtteranceId)
        pendingResult = result
        if (!isReady) {
            queuedText = trimmed
            queuedLang = lang
            return
        }
        speakNow(trimmed, lang)
    }

    private fun speakNow(text: String, lang: String) {
        val locale = if (lang.startsWith("zh", ignoreCase = true)) {
            Locale.SIMPLIFIED_CHINESE
        } else {
            Locale.US
        }
        tts?.language = locale
        tts?.setSpeechRate(if (lang.startsWith("zh", ignoreCase = true)) 1.0f else 0.92f)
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
