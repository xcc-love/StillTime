package com.stilltime.stilltime.utils

import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import kotlin.math.abs

/**
 * 基于加速度传感器的横竖屏防抖判定器
 * 无论设备向左横置还是向右横置，连续稳定 1.2 秒后触发横屏回调；
 * 只要手机离开横屏姿态保持 350ms 即可解除锁定，确保下次横屏可再次触发。
 */
class OrientationDetector(
    private val sensorManager: SensorManager,
    private val onLandscapeStable: () -> Unit,
    private val onPortraitStable: () -> Unit
) : SensorEventListener {

    private var accelerometer: Sensor? = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    private var isListening = false

    private var landscapeSinceMs: Long = 0L
    private var nonLandscapeSinceMs: Long = 0L
    private var portraitSinceMs: Long = 0L
    private var lastReportedState: Int = STATE_UNKNOWN

    companion object {
        private const val STATE_UNKNOWN = 0
        private const val STATE_LANDSCAPE = 1
        private const val STATE_PORTRAIT = 2

        private const val LANDSCAPE_HOLD_MS = 1200L
        private const val LEAVE_LANDSCAPE_MS = 350L
        private const val PORTRAIT_HOLD_MS = 1600L
    }

    fun start() {
        if (isListening || accelerometer == null) return
        reset()
        sensorManager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_NORMAL)
        isListening = true
    }

    fun stop() {
        if (!isListening) return
        sensorManager.unregisterListener(this)
        isListening = false
        reset()
    }

    /**
     * 外部通知：待机页已退出，重置横屏触发锁，允许用户离开横屏后再次触发
     */
    fun resetTriggerLock() {
        landscapeSinceMs = 0L
        lastReportedState = STATE_UNKNOWN
    }

    private fun reset() {
        landscapeSinceMs = 0L
        nonLandscapeSinceMs = 0L
        portraitSinceMs = 0L
        lastReportedState = STATE_UNKNOWN
    }

    override fun onSensorChanged(event: SensorEvent?) {
        val values = event?.values ?: return
        val x = abs(values[0])
        val y = abs(values[1])
        val now = System.currentTimeMillis()

        // 横屏判定：X 轴重力分量较大，Y 轴重力分量较小
        val isLandscape = x >= 6.8f && y <= 3.8f
        // 明确竖屏判定（用于自动关闭已打开的待机页）
        val isPortrait = y >= 6.5f && x <= 4.2f

        if (isLandscape) {
            nonLandscapeSinceMs = 0L
            portraitSinceMs = 0L
            if (landscapeSinceMs == 0L) {
                landscapeSinceMs = now
            } else if (now - landscapeSinceMs >= LANDSCAPE_HOLD_MS && lastReportedState != STATE_LANDSCAPE) {
                lastReportedState = STATE_LANDSCAPE
                onLandscapeStable()
            }
        } else {
            landscapeSinceMs = 0L
            // 只要离开横屏姿态超过 350ms，就解除横屏触发锁，保证下次再横屏能正常触发
            if (nonLandscapeSinceMs == 0L) {
                nonLandscapeSinceMs = now
            } else if (now - nonLandscapeSinceMs >= LEAVE_LANDSCAPE_MS && lastReportedState == STATE_LANDSCAPE) {
                lastReportedState = STATE_UNKNOWN
            }

            if (isPortrait) {
                if (portraitSinceMs == 0L) {
                    portraitSinceMs = now
                } else if (now - portraitSinceMs >= PORTRAIT_HOLD_MS && lastReportedState != STATE_PORTRAIT) {
                    lastReportedState = STATE_PORTRAIT
                    onPortraitStable()
                }
            } else {
                portraitSinceMs = 0L
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
}
