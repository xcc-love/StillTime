package com.stilltime.stilltime

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.view.Surface
import android.view.WindowManager
import kotlin.math.abs
import com.stilltime.stilltime.service.StandByMonitorService
import com.stilltime.stilltime.utils.PcmAudioPlayer
import com.stilltime.stilltime.utils.TtsManager
import com.stilltime.stilltime.utils.VoiceRecognizerHelper
import com.stilltime.stilltime.utils.WakeAudioRecorder
import com.stilltime.stilltime.utils.WakeChimePlayer
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodChannel

/**
 * 独立横屏待机 Activity
 * 挂载 Flutter /standby 路由，支持在锁屏界面上方直接亮屏常亮展示
 */
class StandByActivity : FlutterActivity(), SensorEventListener {

    companion object {
        private const val CONTROL_CHANNEL = "com.stilltime.stilltime/standby_control"
        private const val EVENT_CHANNEL = "com.stilltime.stilltime/standby_events"
        private const val AUDIO_PCM_CHANNEL = "com.stilltime.stilltime/audio_pcm_stream"
    }

    private var eventSink: EventChannel.EventSink? = null
    private var sensorManager: SensorManager? = null
    private var lightSensor: Sensor? = null
    private var accelSensor: Sensor? = null

    private var lastBatteryLevel = 100
    private var lastIsCharging = false
    private var lastLux = 100f
    private var lastSentLux = -1f
    private var lastTiltX = 0f
    private var lastSentTiltX = 0f
    private var lastShakeImpulse = 0f
    private var prevAccelY = 0f
    private var pendingActiveId: String? = null
    private var ttsManager: TtsManager? = null
    private var pcmPlayer: PcmAudioPlayer? = null
    private var voiceHelper: VoiceRecognizerHelper? = null
    private var wakeRecorder: WakeAudioRecorder? = null

    private val closeAndBatteryReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                StandByMonitorService.ACTION_CLOSE_STANDBY -> {
                    eventSink?.success(
                        mapOf(
                            "batteryLevel" to lastBatteryLevel,
                            "isCharging" to lastIsCharging,
                            "lux" to lastLux,
                            "shouldClose" to true
                        )
                    )
                    finish()
                }
                Intent.ACTION_BATTERY_CHANGED -> {
                    val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, 100)
                    val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
                    val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
                    lastBatteryLevel = if (scale > 0) (level * 100 / scale) else level
                    lastIsCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                        status == BatteryManager.BATTERY_STATUS_FULL
                    pushDeviceState()
                }
            }
        }
    }

    override fun getInitialRoute(): String = "/standby"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        applyEnterTransition()
        StandByMonitorService.isStandByShowing = true
        pendingActiveId = intent?.getStringExtra("active_id")

        // 允许在锁屏上展示并点亮屏幕，同时保持常亮
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        lightSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_LIGHT)
        accelSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)

        val filter = IntentFilter().apply {
            addAction(StandByMonitorService.ACTION_CLOSE_STANDBY)
            addAction(Intent.ACTION_BATTERY_CHANGED)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(closeAndBatteryReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(closeAndBatteryReceiver, filter)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        pendingActiveId = intent.getStringExtra("active_id")
        pushDeviceState()
    }

    override fun onResume() {
        super.onResume()
        StandByMonitorService.isStandByShowing = true
        lightSensor?.let {
            sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
        }
        accelSensor?.let {
            sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_UI)
        }
        pushDeviceState()
    }

    override fun onPause() {
        super.onPause()
        pendingActiveId = null
        wakeRecorder?.stop()
        sensorManager?.unregisterListener(this)
        if (isFinishing) {
            StandByMonitorService.notifyStandByClosed(this)
        } else {
            StandByMonitorService.isStandByShowing = false
        }
    }

    override fun finish() {
        super.finish()
        applyExitTransition()
    }

    private fun applyEnterTransition() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            overrideActivityTransition(
                OVERRIDE_TRANSITION_OPEN,
                R.anim.standby_fade_in,
                R.anim.standby_fade_out
            )
        } else {
            @Suppress("DEPRECATION")
            overridePendingTransition(R.anim.standby_fade_in, R.anim.standby_fade_out)
        }
    }

    private fun applyExitTransition() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            overrideActivityTransition(
                OVERRIDE_TRANSITION_CLOSE,
                R.anim.standby_fade_in,
                R.anim.standby_fade_out
            )
        } else {
            @Suppress("DEPRECATION")
            overridePendingTransition(R.anim.standby_fade_in, R.anim.standby_fade_out)
        }
    }

    override fun onDestroy() {
        StandByMonitorService.notifyStandByClosed(this)
        eventSink = null
        wakeRecorder?.stop()
        wakeRecorder = null
        voiceHelper?.destroy()
        voiceHelper = null
        pcmPlayer?.stop()
        pcmPlayer = null
        ttsManager?.shutdown()
        ttsManager = null
        try {
            unregisterReceiver(closeAndBatteryReceiver)
        } catch (_: Exception) {}
        super.onDestroy()
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        if (ttsManager == null) {
            ttsManager = TtsManager(this)
        }
        if (pcmPlayer == null) {
            pcmPlayer = PcmAudioPlayer()
        }
        if (voiceHelper == null) {
            voiceHelper = VoiceRecognizerHelper(this)
        }
        if (wakeRecorder == null) {
            wakeRecorder = WakeAudioRecorder(this)
        }

        EventChannel(flutterEngine.dartExecutor.binaryMessenger, AUDIO_PCM_CHANNEL)
            .setStreamHandler(wakeRecorder)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CONTROL_CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "closeStandByActivity" -> {
                        finish()
                        result.success(null)
                    }
                    "getStandByLaunchActiveId" -> {
                        val id = pendingActiveId
                        pendingActiveId = null
                        result.success(id)
                    }
                    "ttsSpeak" -> {
                        val text = call.argument<String>("text") ?: ""
                        val lang = call.argument<String>("lang") ?: "en-US"
                        ttsManager?.speak(text, lang, result) ?: result.success(null)
                    }
                    "ttsStop" -> {
                        pcmPlayer?.stop()
                        ttsManager?.stop()
                        result.success(null)
                    }
                    "playPcmAudio" -> {
                        val bytes = call.argument<ByteArray>("pcm") ?: ByteArray(0)
                        val sr = call.argument<Int>("sampleRate") ?: 22050
                        pcmPlayer?.play(bytes, sr, result) ?: result.success(null)
                    }
                    "stopPcmAudio" -> {
                        pcmPlayer?.stop()
                        result.success(null)
                    }
                    "startVoiceListen" -> {
                        voiceHelper?.startVoiceListen(result)
                            ?: result.success(mapOf("status" to "unavailable"))
                    }
                    "cancelVoiceListen" -> {
                        voiceHelper?.cancel()
                        result.success(null)
                    }
                    "startWakeAudioStream" -> {
                        val ok = wakeRecorder?.start() ?: false
                        result.success(ok)
                    }
                    "stopWakeAudioStream" -> {
                        wakeRecorder?.stop()
                        result.success(null)
                    }
                    "checkMicPermission" -> {
                        result.success(wakeRecorder?.hasRecordPermission() ?: false)
                    }
                    "playWakeChime" -> {
                        WakeChimePlayer.play(result)
                    }
                    else -> result.notImplemented()
                }
            }

        EventChannel(flutterEngine.dartExecutor.binaryMessenger, EVENT_CHANNEL)
            .setStreamHandler(object : EventChannel.StreamHandler {
                override fun onListen(arguments: Any?, events: EventChannel.EventSink?) {
                    eventSink = events
                    pushDeviceState()
                }

                override fun onCancel(arguments: Any?) {
                    eventSink = null
                }
            })
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        voiceHelper?.onRequestPermissionsResult(requestCode, grantResults)
    }

    override fun onSensorChanged(event: SensorEvent?) {
        when (event?.sensor?.type) {
            Sensor.TYPE_LIGHT -> {
                lastLux = event.values.firstOrNull() ?: 100f
                if (lastSentLux < 0f || abs(lastLux - lastSentLux) > 2.5f) {
                    lastSentLux = lastLux
                    pushDeviceState()
                }
            }
            Sensor.TYPE_ACCELEROMETER -> {
                val rawY = event.values.getOrNull(1) ?: 0f
                @Suppress("DEPRECATION")
                val rotation = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    display?.rotation ?: Surface.ROTATION_90
                } else {
                    windowManager.defaultDisplay.rotation
                }
                // 根据横屏方向矫正左右倾斜符号，使液体始终朝低处流动
                val signedY = if (rotation == Surface.ROTATION_270) rawY else -rawY
                val normalizedTilt = (signedY / 9.81f).coerceIn(-1f, 1f)
                // 晃动冲量：检测横向加速度的瞬时变化
                val delta = abs(signedY - prevAccelY)
                prevAccelY = signedY
                lastTiltX = normalizedTilt
                lastShakeImpulse = (delta / 9.81f).coerceIn(0f, 1.5f)
                // 死区过滤：静置时避免高频跨端推送，显著降低 CPU 与发热
                if (abs(lastTiltX - lastSentTiltX) > 0.02f || lastShakeImpulse > 0.06f) {
                    lastSentTiltX = lastTiltX
                    pushDeviceState()
                }
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    private fun pushDeviceState() {
        eventSink?.success(
            mapOf(
                "batteryLevel" to lastBatteryLevel,
                "isCharging" to lastIsCharging,
                "lux" to lastLux,
                "tiltX" to lastTiltX.toDouble(),
                "shakeImpulse" to lastShakeImpulse.toDouble(),
                "shouldClose" to false,
                "activeId" to pendingActiveId
            )
        )
    }
}
