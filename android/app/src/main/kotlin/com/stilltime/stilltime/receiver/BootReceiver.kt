package com.stilltime.stilltime.receiver

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import com.stilltime.stilltime.service.StandByMonitorService

/**
 * 开机自启恢复后台待机监听
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != Intent.ACTION_BOOT_COMPLETED) return
        if (!StandByMonitorService.shouldAutoStartOnBoot(context)) return

        val serviceIntent = Intent(context, StandByMonitorService::class.java).apply {
            action = StandByMonitorService.ACTION_START
            putExtra(
                StandByMonitorService.EXTRA_REQUIRE_CHARGING,
                StandByMonitorService.getSavedRequireCharging(context)
            )
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent)
        } else {
            context.startService(serviceIntent)
        }
    }
}
