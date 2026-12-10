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
import android.view.WindowManager
import com.stilltime.stilltime.service.StandByMonitorService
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
    }

    private var eventSink: EventChannel.EventSink? = null
    private var sensorManager: SensorManager? = null
    private var lightSensor: Sensor? = null

    private var lastBatteryLevel = 100
    private var lastIsCharging = false
    private var lastLux = 100f
    private var pendingActiveId: String? = null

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
        lightSensor?.let {
            sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
        }
        pushDeviceState()
    }

    override fun onPause() {
        super.onPause()
        pendingActiveId = null
        sensorManager?.unregisterListener(this)
    }

    override fun onDestroy() {
        StandByMonitorService.isStandByShowing = false
        try {
            unregisterReceiver(closeAndBatteryReceiver)
        } catch (_: Exception) {}
        super.onDestroy()
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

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

    override fun onSensorChanged(event: SensorEvent?) {
        if (event?.sensor?.type == Sensor.TYPE_LIGHT) {
            lastLux = event.values.firstOrNull() ?: 100f
            pushDeviceState()
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    private fun pushDeviceState() {
        eventSink?.success(
            mapOf(
                "batteryLevel" to lastBatteryLevel,
                "isCharging" to lastIsCharging,
                "lux" to lastLux,
                "shouldClose" to false,
                "activeId" to pendingActiveId
            )
        )
    }
}
