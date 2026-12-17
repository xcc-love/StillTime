package com.stilltime.stilltime

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.stilltime.stilltime.service.StandByMonitorService
import com.stilltime.stilltime.utils.PcmAudioPlayer
import com.stilltime.stilltime.utils.PermissionHelper
import com.stilltime.stilltime.utils.TtsManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * 主配置页 Activity：负责与 Flutter UI 通信并控制原生后台监听服务
 */
class MainActivity : FlutterActivity() {

    companion object {
        private const val CONTROL_CHANNEL = "com.stilltime.stilltime/standby_control"
    }

    private var ttsManager: TtsManager? = null
    private var pcmPlayer: PcmAudioPlayer? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        if (ttsManager == null) {
            ttsManager = TtsManager(this)
        }
        if (pcmPlayer == null) {
            pcmPlayer = PcmAudioPlayer()
        }

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CONTROL_CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "getPermissionStatus" -> {
                        result.success(PermissionHelper.getStatusMap(this))
                    }
                    "requestOverlayPermission" -> {
                        PermissionHelper.requestOverlayPermission(this)
                        result.success(null)
                    }
                    "requestBatteryOptimization" -> {
                        PermissionHelper.requestBatteryOptimization(this)
                        result.success(null)
                    }
                    "requestNotificationPermission" -> {
                        PermissionHelper.requestNotificationPermission(this)
                        result.success(null)
                    }
                    "openVendorSettings" -> {
                        PermissionHelper.openVendorOrAppSettings(this)
                        result.success(null)
                    }
                    "startMonitorService" -> {
                        val requireCharging = call.argument<Boolean>("requireCharging") ?: false
                        val intent = Intent(this, StandByMonitorService::class.java).apply {
                            action = StandByMonitorService.ACTION_START
                            putExtra(StandByMonitorService.EXTRA_REQUIRE_CHARGING, requireCharging)
                        }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            startForegroundService(intent)
                        } else {
                            startService(intent)
                        }
                        result.success(true)
                    }
                    "stopMonitorService" -> {
                        val intent = Intent(this, StandByMonitorService::class.java).apply {
                            action = StandByMonitorService.ACTION_STOP
                        }
                        startService(intent)
                        result.success(null)
                    }
                    "updateTriggerConfig" -> {
                        val requireCharging = call.argument<Boolean>("requireCharging") ?: false
                        StandByMonitorService.persistState(
                            this,
                            active = StandByMonitorService.isRunning,
                            requireCharging = requireCharging
                        )
                        if (StandByMonitorService.isRunning) {
                            val intent = Intent(this, StandByMonitorService::class.java).apply {
                                action = StandByMonitorService.ACTION_UPDATE_CONFIG
                                putExtra(StandByMonitorService.EXTRA_REQUIRE_CHARGING, requireCharging)
                            }
                            startService(intent)
                        }
                        result.success(null)
                    }
                    "launchStandByPreview" -> {
                        val activeId = call.argument<String>("activeId")
                        val intent = Intent(this, StandByActivity::class.java).apply {
                            if (activeId != null) {
                                putExtra("active_id", activeId)
                            }
                        }
                        startActivity(intent)
                        result.success(null)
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
                    "checkMicPermission" -> {
                        val granted = ContextCompat.checkSelfPermission(
                            this,
                            Manifest.permission.RECORD_AUDIO
                        ) == PackageManager.PERMISSION_GRANTED
                        result.success(granted)
                    }
                    "requestMicPermission" -> {
                        ActivityCompat.requestPermissions(
                            this,
                            arrayOf(Manifest.permission.RECORD_AUDIO),
                            2003
                        )
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    override fun onDestroy() {
        pcmPlayer?.stop()
        pcmPlayer = null
        ttsManager?.shutdown()
        ttsManager = null
        super.onDestroy()
    }
}
