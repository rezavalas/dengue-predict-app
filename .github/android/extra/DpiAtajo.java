package io.github.rezavalas.denguepredictia;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;

/** Al abrir la app por primera vez pide al lanzador agregar el ícono a la pantalla de inicio.
 *  (Instalada desde un APK, Android la deja solo en el cajón de aplicaciones.) */
public final class DpiAtajo {
    private DpiAtajo() {}

    static void pedir(Context c) {
        SharedPreferences p = c.getSharedPreferences("dpi", Context.MODE_PRIVATE);
        if (p.getBoolean("atajo_pedido", false)) return;
        p.edit().putBoolean("atajo_pedido", true).apply();
        try {
            if (!ShortcutManagerCompat.isRequestPinShortcutSupported(c)) return;
            Intent i = new Intent(c, LauncherActivity.class).setAction(Intent.ACTION_MAIN)
                    .addCategory(Intent.CATEGORY_LAUNCHER);
            ShortcutInfoCompat s = new ShortcutInfoCompat.Builder(c, "dengue-predict-inicio")
                    .setShortLabel("Dengue Predict").setLongLabel("DENGUE PREDICT IA")
                    .setIcon(IconCompat.createWithResource(c, R.mipmap.ic_launcher)).setIntent(i).build();
            ShortcutManagerCompat.requestPinShortcut(c, s, null);
        } catch (Exception e) {
            // Sin atajo: la app sigue en el cajón de aplicaciones.
        }
    }
}
