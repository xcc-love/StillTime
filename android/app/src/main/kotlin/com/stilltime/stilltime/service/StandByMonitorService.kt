package com.stilltime.stilltime.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.hardware.SensorManager
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import com.stilltime.stilltime.MainActivity
import com.stilltime.stilltime.R
import com.stilltime.stilltime.StandByActivity
import com.stilltime.stilltime.utils.OrientationDetector
import com.stilltime.stilltime.utils.PermissionHelper

/**
 * 纯原生后台横屏待机监听服务（不加载 FlutterEngine，极低内存占用）
 */
class StandByMonitorService : Service() {

    companion object {
        const val ACTION_START = "com.stilltime.action.START"
        const val ACTION_STOP = "com.stilltime.action.STOP"
        const val ACTION_UPDATE_CONFIG = "com.stilltime.action.UPDATE_CONFIG"
        const val ACTION_CLOSE_STANDBY = "com.stilltime.action.CLOSE_STANDBY"
        const val EXTRA_REQUIRE_CHARGING = "extra_require_charging"

        private const val CHANNEL_ID = "stilltime_monitor_channel"
        private const val NOTIFICATION_ID = 10086
        private const val PREFS_NAME = "stilltime_native_prefs"
        private const val KEY_MONITOR_ACTIVE = "monitor_active"
        private const val KEY_REQUIRE_CHARGING = "require_charging"

        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        var isStandByShowing: Boolean = false

        @Volatile
        var lastStandByClosedAtMs: Long = 0L

        fun notifyStandByClosed(context: Context) {
            isStandByShowing = false
            lastStandByClosedAtMs = System.currentTimeMillis()
            val intent = Intent(ACTION_STANDBY_CLOSED).setPackage(context.packageName)
            context.sendBroadcast(intent)
        }

        private const val ACTION_STANDBY_CLOSED = "com.stilltime.action.STANDBY_CLOSED"

        fun persistState(context: Context, active: Boolean, requireCharging: Boolean) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_MONITOR_ACTIVE, active)
                .putBoolean(KEY_REQUIRE_CHARGING, requireCharging)
                .apply()
        }

        fun shouldAutoStartOnBoot(context: Context): Boolean {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_MONITOR_ACTIVE, false)
        }

        fun getSavedRequireCharging(context: Context): Boolean {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_REQUIRE_CHARGING, false)
        }
    }

    private var requireCharging: Boolean = false
    private var isCharging: Boolean = false
    private var isScreenOn: Boolean = true
    private var orientationDetector: OrientationDetector? = null
    private val handler = Handler(Looper.getMainLooper())
    private val pauseSensorRunnable = Runnable { orientationDetector?.stop() }

    private val systemReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_POWER_CONNECTED -> {
                    isCharging = true
                    evaluateSensorState()
                }
                Intent.ACTION_POWER_DISCONNECTED -> {
                    isCharging = false
                    evaluateSensorState()
                    if (requireCharging && isStandByShowing) {
                        sendBroadcast(Intent(ACTION_CLOSE_STANDBY).setPackage(packageName))
                    }
                }
                Intent.ACTION_SCREEN_ON -> {
                    isScreenOn = true
                    evaluateSensorState()
                }
                Intent.ACTION_SCREEN_OFF -> {
                    isScreenOn = false
                    // 息屏后延时 5 秒暂停传感器，减少后台耗电
                    if (!isCharging) {
                        handler.postDelayed(pauseSensorRunnable, 5000L)
                    }
                }
                ACTION_STANDBY_CLOSED -> {
                    orientationDetector?.resetTriggerLock()
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        createNotificationChannel()
        startForegroundCompat()

        isCharging = checkInitialCharging()
        val sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        orientationDetector = OrientationDetector(
            sensorManager = sensorManager,
            onLandscapeStable = { handleLandscapeStable() },
            onPortraitStable = { handlePortraitStable() }
        )

        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_POWER_CONNECTED)
            addAction(Intent.ACTION_POWER_DISCONNECTED)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(ACTION_STANDBY_CLOSED)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(systemReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(systemReceiver, filter)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                persistState(this, active = false, requireCharging = requireCharging)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_UPDATE_CONFIG, ACTION_START, null -> {
                if (intent?.hasExtra(EXTRA_REQUIRE_CHARGING) == true) {
                    requireCharging = intent.getBooleanExtra(EXTRA_REQUIRE_CHARGING, false)
                } else {
                    requireCharging = getSavedRequireCharging(this)
                }
                persistState(this, active = true, requireCharging = requireCharging)
                evaluateSensorState()
            }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        orientationDetector?.stop()
        try {
            unregisterReceiver(systemReceiver)
        } catch (_: Exception) {}
        isRunning = false
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun checkInitialCharging(): Boolean {
        val batteryIntent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val status = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        return status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL
    }

    private fun evaluateSensorState() {
        handler.removeCallbacks(pauseSensorRunnable)
        val shouldSense = if (requireCharging) {
            isCharging
        } else {
            // 无需充电也能触发：亮屏期间或正在充电时持续感知横屏
            isScreenOn || isCharging
        }
        if (shouldSense) {
            orientationDetector?.start()
        } else {
            orientationDetector?.stop()
        }
    }

    private fun handleLandscapeStable() {
        if (requireCharging && !isCharging) return
        if (isStandByShowing) return
        // 手动退出后保留 2.5 秒冷却期，避免退出瞬间手机还横着立刻又弹起
        // 冷却期内丢弃时必须重置触发锁，防止 lastReportedState 提前锁死在横屏态导致后续无法再次唤醒
        if (System.currentTimeMillis() - lastStandByClosedAtMs < 2500L) {
            orientationDetector?.resetTriggerLock()
            return
        }
        if (!PermissionHelper.isOverlayGranted(this)) return

        val launchIntent = Intent(this, StandByActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        startActivity(launchIntent)
    }

    private fun handlePortraitStable() {
        if (isStandByShowing) {
            sendBroadcast(Intent(ACTION_CLOSE_STANDBY).setPackage(packageName))
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "StillTime 自动待机监听",
                NotificationManager.IMPORTANCE_MIN
            ).apply {
                description = "监测设备横置姿态以自动唤醒待机显示"
                setShowBadge(false)
            }
            val nm = getSystemService(NotificationManager::class.java)
            nm?.createNotificationChannel(channel)
        }
    }

    private fun startForegroundCompat() {
        val tapIntent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }

        val notification = builder
            .setContentTitle("StillTime 自动待机运行中")
            .setContentText("横置手机即可自动唤醒待机时钟")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }
}
