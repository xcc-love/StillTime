package com.stilltime.stilltime.utils

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Handler
import android.os.Looper
import io.flutter.plugin.common.MethodChannel
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * 轻量级唤醒提示音播放器
 * 直接在内存合成约 160ms 的柔和双音阶水滴提示音，零资源占用且无爆音
 */
object WakeChimePlayer {
    private const val SAMPLE_RATE = 24000
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var cachedPcm: ShortArray? = null

    fun play(result: MethodChannel.Result) {
        thread(start = true, name = "stilltime-wake-chime") {
            var track: AudioTrack? = null
            try {
                val pcm = cachedPcm ?: buildChimePcm().also { cachedPcm = it }
                val minBuf = AudioTrack.getMinBufferSize(
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
                )
                val bufBytes = maxOf(minBuf, pcm.size * 2)

                track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(SAMPLE_RATE)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build()
                    )
                    .setBufferSizeInBytes(bufBytes)
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .build()

                track.write(pcm, 0, pcm.size)
                track.play()

                // 等待约 175ms 让短提示音完整衰减后再通知 Dart 层开启 SpeechRecognizer
                Thread.sleep(175)
            } catch (_: Exception) {
                // 提示音播放失败不阻断后续语音识别流程
            } finally {
                try {
                    track?.stop()
                } catch (_: Exception) {
                }
                try {
                    track?.release()
                } catch (_: Exception) {
                }
                mainHandler.post { result.success(null) }
            }
        }
    }

    /**
     * 合成柔和双音阶提示音：D6(1174.66Hz) -> A6(1760Hz)，带平滑淡入淡出包络
     */
    private fun buildChimePcm(): ShortArray {
        val durationSec = 0.165
        val totalSamples = (SAMPLE_RATE * durationSec).toInt()
        val out = ShortArray(totalSamples)
        val split = (totalSamples * 0.42).toInt()

        for (i in 0 until totalSamples) {
            val t = i.toDouble() / SAMPLE_RATE
            val sampleVal = if (i < split) {
                val localT = i.toDouble() / SAMPLE_RATE
                val env = (1.0 - exp(-localT * 180.0)) * exp(-localT * 18.0)
                sin(2.0 * PI * 1174.66 * t) * env
            } else {
                val localT = (i - split).toDouble() / SAMPLE_RATE
                val env = (1.0 - exp(-localT * 200.0)) * exp(-localT * 24.0)
                (sin(2.0 * PI * 1760.0 * t) * 0.85 +
                    sin(2.0 * PI * 2349.32 * t) * 0.15) * env
            }
            out[i] = (sampleVal * 0.42 * Short.MAX_VALUE)
                .toInt()
                .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
                .toShort()
        }
        return out
    }
}
