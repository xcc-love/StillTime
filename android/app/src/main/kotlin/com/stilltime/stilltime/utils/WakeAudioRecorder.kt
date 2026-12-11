package com.stilltime.stilltime.utils

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import io.flutter.plugin.common.EventChannel

/**
 * 16kHz 16-bit 单声道低功耗 PCM 音频流采集器（仅供前台离线唤醒词引擎使用）
 * - 未解锁锁屏状态下绝不开启麦克风
 * - 页面暂停或销毁时立即释放 AudioRecord，杜绝后台录音与内存泄漏
 */
class WakeAudioRecorder(private val activity: Activity) : EventChannel.StreamHandler {

    companion object {
        const val REQ_WAKE_MIC = 2002
        private const val SAMPLE_RATE = 16000
        // 每次读取 800 个采样点 (50ms = 1600 bytes)，缩短唤醒响应延迟
        private const val CHUNK_BYTES = 1600
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    @Volatile
    private var eventSink: EventChannel.EventSink? = null
    @Volatile
    private var isRecording = false
    private var audioRecord: AudioRecord? = null
    private var recordThread: Thread? = null

    override fun onListen(arguments: Any?, events: EventChannel.EventSink?) {
        eventSink = events
    }

    override fun onCancel(arguments: Any?) {
        eventSink = null
    }

    fun hasRecordPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            activity,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun requestRecordPermission() {
        ActivityCompat.requestPermissions(
            activity,
            arrayOf(Manifest.permission.RECORD_AUDIO),
            REQ_WAKE_MIC
        )
    }

    fun start(): Boolean {
        if (isRecording) return true

        // 1. 锁屏未解锁时严格禁止开启常驻麦克风
        val km = activity.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        if (km != null && km.isKeyguardLocked) {
            return false
        }

        // 2. 检查麦克风权限
        if (!hasRecordPermission()) {
            return false
        }

        val minBuf = AudioRecord.getMinBufferSize(
            SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        )
        if (minBuf <= 0) return false

        val bufferSize = maxOf(minBuf * 2, CHUNK_BYTES * 2)
        return try {
            // 使用原始 MIC 声源，避免部分机型 VOICE_RECOGNITION 激进近场降噪过滤掉远距离或轻声人声
            val recorder = AudioRecord(
                MediaRecorder.AudioSource.MIC,
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                bufferSize
            )
            if (recorder.state != AudioRecord.STATE_INITIALIZED) {
                recorder.release()
                return false
            }

            audioRecord = recorder
            recorder.startRecording()
            isRecording = true

            recordThread = Thread({
                val buf = ByteArray(CHUNK_BYTES)
                while (isRecording) {
                    val read = try {
                        recorder.read(buf, 0, buf.size)
                    } catch (_: Exception) {
                        -1
                    }
                    if (read > 0) {
                        val copy = buf.copyOf(read)
                        mainHandler.post {
                            if (isRecording) {
                                eventSink?.success(copy)
                            }
                        }
                    } else if (read < 0) {
                        break
                    }
                }
            }, "StillTimeWakeAudio").apply {
                isDaemon = true
                start()
            }
            true
        } catch (_: SecurityException) {
            stop()
            false
        } catch (_: Exception) {
            stop()
            false
        }
    }

    fun stop() {
        isRecording = false
        try {
            recordThread?.join(150)
        } catch (_: Exception) {}
        recordThread = null

        try {
            audioRecord?.let {
                if (it.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
                    it.stop()
                }
                it.release()
            }
        } catch (_: Exception) {}
        audioRecord = null
    }
}
