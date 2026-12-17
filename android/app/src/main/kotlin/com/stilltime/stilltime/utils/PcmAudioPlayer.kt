package com.stilltime.stilltime.utils

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Handler
import android.os.Looper
import io.flutter.plugin.common.MethodChannel
import kotlin.concurrent.thread

/**
 * 轻量级原生 PCM 语音播放器（用于播放 sherpa-onnx 离线合成的语音波形）
 * - 支持随时 stop() 打断播放，不阻塞 UI 线程
 * - 播放自然结束或被打断时准确回调 MethodChannel.Result
 */
class PcmAudioPlayer {
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var isPlaying = false
    @Volatile
    private var activeTrack: AudioTrack? = null
    private var pendingResult: MethodChannel.Result? = null
    private val lock = Any()

    fun play(pcmBytes: ByteArray, sampleRate: Int, result: MethodChannel.Result) {
        stop()
        if (pcmBytes.isEmpty() || sampleRate <= 0) {
            result.success(null)
            return
        }

        synchronized(lock) {
            pendingResult = result
            isPlaying = true
        }

        thread(start = true, name = "StillTimePcmPlayer") {
            var track: AudioTrack? = null
            try {
                val minBuf = AudioTrack.getMinBufferSize(
                    sampleRate,
                    AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
                )
                val bufSize = maxOf(minBuf * 2, 4096)

                track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build()
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(sampleRate)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build()
                    )
                    .setBufferSizeInBytes(bufSize)
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .build()

                synchronized(lock) {
                    if (!isPlaying) {
                        track.release()
                        return@thread
                    }
                    activeTrack = track
                }

                track.play()

                var offset = 0
                val chunk = 4096
                while (isPlaying && offset < pcmBytes.size) {
                    val toWrite = minOf(chunk, pcmBytes.size - offset)
                    val written = track.write(pcmBytes, offset, toWrite)
                    if (written <= 0) break
                    offset += written
                }

                if (isPlaying) {
                    // 等待末尾音频帧播放完毕（补 80ms 尾音缓冲）
                    Thread.sleep(80)
                }
            } catch (_: Exception) {
            } finally {
                synchronized(lock) {
                    if (activeTrack === track) {
                        activeTrack = null
                    }
                    isPlaying = false
                }
                try {
                    track?.stop()
                } catch (_: Exception) {}
                try {
                    track?.release()
                } catch (_: Exception) {}
                finishPending()
            }
        }
    }

    fun stop() {
        val trackToStop: AudioTrack?
        synchronized(lock) {
            isPlaying = false
            trackToStop = activeTrack
            activeTrack = null
        }
        try {
            trackToStop?.pause()
            trackToStop?.flush()
            trackToStop?.stop()
        } catch (_: Exception) {}
        finishPending()
    }

    private fun finishPending() {
        val res: MethodChannel.Result?
        synchronized(lock) {
            res = pendingResult
            pendingResult = null
        }
        if (res != null) {
            mainHandler.post { res.success(null) }
        }
    }
}
