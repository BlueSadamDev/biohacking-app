// Module maison (lot 5d) : moments où l'écran s'allume et s'éteint, pour le temps d'écran du soir.
// Seuls ces deux types d'événements sont renvoyés, jamais les apps utilisées. Aucun appel réseau.

package expo.modules.screentime

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ScreenTimeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ScreenTime")

    /** L'utilisateur a-t-il accordé « Accès aux données d'utilisation » à Aube ? */
    Function("hasAccess") {
      hasAccess()
    }

    /** Ouvre la page des réglages Android où l'on accorde cet accès. */
    Function("openAccessSettings") {
      val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
      val activity = appContext.currentActivity
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context().startActivity(intent)
      }
      true
    }

    /** Écran allumé (on = true) ou éteint (on = false) entre deux instants, dans l'ordre. */
    Function("screenEvents") { startMs: Double, endMs: Double ->
      val out = mutableListOf<Map<String, Any>>()
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || !hasAccess()) return@Function out
      val manager = context().getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
      val events = manager.queryEvents(startMs.toLong(), endMs.toLong())
      val event = UsageEvents.Event()
      while (events.hasNextEvent()) {
        events.getNextEvent(event)
        when (event.eventType) {
          SCREEN_INTERACTIVE -> out.add(mapOf("time" to event.timeStamp.toDouble(), "on" to true))
          SCREEN_NON_INTERACTIVE -> out.add(mapOf("time" to event.timeStamp.toDouble(), "on" to false))
        }
      }
      out
    }
  }

  private fun context(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun hasAccess(): Boolean {
    val ctx = context()
    val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
      } else {
        @Suppress("DEPRECATION")
        ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
      }
    if (mode == AppOpsManager.MODE_DEFAULT) {
      return ctx.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  companion object {
    // UsageEvents.Event.SCREEN_INTERACTIVE / SCREEN_NON_INTERACTIVE (Android 9 et plus).
    const val SCREEN_INTERACTIVE = 15
    const val SCREEN_NON_INTERACTIVE = 16
  }
}
