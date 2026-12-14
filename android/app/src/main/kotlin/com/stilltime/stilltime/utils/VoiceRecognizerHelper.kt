package com.stilltime.stilltime.utils

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import io.flutter.plugin.common.MethodChannel

/**
 * 原生语音识别与锁屏安全解锁助手
 * - 未解锁锁屏状态下先通过 KeyguardManager 引导解锁，解锁成功后自动开始聆听
 * - 已解锁状态下检查 RECORD_AUDIO 权限并调用系统 SpeechRecognizer
 */
class VoiceRecognizerHelper(private val activity: Activity) {

    companion object {
        const val REQ_RECORD_AUDIO = 2001
    }

    private var recognizer: SpeechRecognizer? = null
    private var pendingResult: MethodChannel.Result? = null
    private var waitingPermissionResult: MethodChannel.Result? = null

    fun startVoiceListen(result: MethodChannel.Result) {
        // 1. 锁屏状态检查：未解锁时禁止后台静默调用麦克风，先引导系统解锁
        val km = activity.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        if (km != null && km.isKeyguardLocked) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                km.requestDismissKeyguard(
                    activity,
                    object : KeyguardManager.KeyguardDismissCallback() {
                        override fun onDismissSucceeded() {
                            activity.runOnUiThread {
                                proceedAfterUnlock(result)
                            }
                        }

                        override fun onDismissCancelled() {
                            result.success(mapOf("status" to "locked_cancelled"))
                        }

                        override fun onDismissError() {
                            result.success(mapOf("status" to "locked_error"))
                        }
                    }
                )
            } else {
                result.success(mapOf("status" to "locked"))
            }
            return
        }

        proceedAfterUnlock(result)
    }

    private fun proceedAfterUnlock(result: MethodChannel.Result) {
        // 2. 麦克风权限检查
        val granted = ContextCompat.checkSelfPermission(
            activity,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

        if (!granted) {
            waitingPermissionResult = result
            ActivityCompat.requestPermissions(
                activity,
                arrayOf(Manifest.permission.RECORD_AUDIO),
                REQ_RECORD_AUDIO
            )
            return
        }

        // 3. 系统语音识别可用性检查
        if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
            result.success(mapOf("status" to "unavailable"))
            return
        }

        beginRecognizing(result)
    }

    fun onRequestPermissionsResult(requestCode: Int, grantResults: IntArray) {
        if (requestCode != REQ_RECORD_AUDIO) return
        val res = waitingPermissionResult ?: return
        waitingPermissionResult = null

        if (grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
                res.success(mapOf("status" to "unavailable"))
            } else {
                beginRecognizing(res)
            }
        } else {
            res.success(mapOf("status" to "permission_denied"))
        }
    }

    private fun beginRecognizing(result: MethodChannel.Result) {
        cancel()
        pendingResult = result
        var latestPartialText = ""
        recognizer = SpeechRecognizer.createSpeechRecognizer(activity).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}

                override fun onError(error: Int) {
                    android.util.Log.w("VoiceRecognizerHelper", "onError code=$error, partial=$latestPartialText")
                    if (latestPartialText.isNotEmpty()) {
                        finishWith(
                            mapOf(
                                "status" to "ok",
                                "text" to latestPartialText,
                                "candidates" to listOf(latestPartialText)
                            )
                        )
                    } else {
                        finishWith(mapOf("status" to "error", "code" to error))
                    }
                }

                override fun onResults(results: Bundle?) {
                    val rawList = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.map { it.trim() }
                        ?.filter { it.isNotEmpty() }
                        ?.distinct()
                        ?: emptyList()
                    val candidates = if (latestPartialText.isNotEmpty() && !rawList.contains(latestPartialText)) {
                        rawList + latestPartialText
                    } else {
                        rawList
                    }
                    if (candidates.isEmpty()) {
                        finishWith(mapOf("status" to "empty"))
                    } else {
                        finishWith(
                            mapOf(
                                "status" to "ok",
                                "text" to candidates.first(),
                                "candidates" to candidates
                            )
                        )
                    }
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    val list = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val partial = list?.firstOrNull()?.trim() ?: ""
                    if (partial.isNotEmpty()) {
                        latestPartialText = partial
                    }
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
        }

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN")
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 3000L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
        }
        try {
            recognizer?.startListening(intent)
        } catch (e: SecurityException) {
            android.util.Log.w("VoiceRecognizerHelper", "startListening SecurityException: ${e.message}")
            finishWith(mapOf("status" to "unavailable"))
        } catch (e: Exception) {
            android.util.Log.w("VoiceRecognizerHelper", "startListening failed: ${e.message}")
            finishWith(mapOf("status" to "error", "message" to (e.message ?: "unknown")))
        }
    }

    fun cancel() {
        val res = pendingResult
        pendingResult = null
        val oldRecognizer = recognizer
        recognizer = null
        try {
            oldRecognizer?.destroy()
        } catch (_: Exception) {}
        safeReply(res, mapOf("status" to "cancelled"))
    }

    fun destroy() {
        waitingPermissionResult = null
        cancel()
    }

    private fun finishWith(payload: Map<String, Any>) {
        val res = pendingResult
        pendingResult = null
        val oldRecognizer = recognizer
        recognizer = null
        try {
            oldRecognizer?.destroy()
        } catch (_: Exception) {}
        safeReply(res, payload)
    }

    private fun safeReply(result: MethodChannel.Result?, payload: Map<String, Any>) {
        if (result == null) return
        try {
            result.success(payload)
        } catch (e: Exception) {
            android.util.Log.w("VoiceRecognizerHelper", "safeReply skipped: ${e.message}")
        }
    }
}
