package com.rmrdevworks.choirloops;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/** Keeps the loop going when the screen locks or another app is opened. It plays nothing itself: the sound comes from the web page. */
public class PlayService extends Service {
    /** Android closes the app if a service is stopped before it has shown its notification, so a quick Stop waits for that. Main thread only. */
    private static boolean wanted, ready;
    private PowerManager.WakeLock awake;

    static void start(Context c) { wanted = true; c.startForegroundService(new Intent(c, PlayService.class)); }
    static void stop(Context c) { wanted = false; if (ready) c.stopService(new Intent(c, PlayService.class)); }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("play", "Playing", NotificationManager.IMPORTANCE_LOW));
        PendingIntent back = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "play").setSmallIcon(R.drawable.ic_note).setContentTitle("Choir Loops is playing").setContentText("Tap to open it").setContentIntent(back).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(1, n);
        ready = true;
        if (!wanted) { stopSelf(); return START_NOT_STICKY; }
        if (awake == null) {
            awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "choirloops:play");
            awake.acquire(6 * 60 * 60 * 1000L);                             // at most 6 hours, in case it is forgotten
        }
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() { ready = false; if (awake != null && awake.isHeld()) awake.release(); super.onDestroy(); }
    @Override public void onTaskRemoved(Intent i) { stopSelf(); }           // swiped away: stop
    @Override public IBinder onBind(Intent i) { return null; }
}
