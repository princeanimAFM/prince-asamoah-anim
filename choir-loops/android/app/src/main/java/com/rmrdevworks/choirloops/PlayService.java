package com.rmrdevworks.choirloops;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/**
 * Keeps the loop going when the screen locks or another app is opened, and puts Pause and Play on the lock screen (and on headset buttons).
 * It plays nothing itself: the sound comes from the web page, which is asked to pause or play. Everything here runs on the main thread.
 */
public class PlayService extends Service {
    interface Control { void play(boolean on); }

    private static final String PLAY = "play", PAUSE = "pause", END = "end";
    private static final long PAUSED_FOR = 60 * 60 * 1000L;                 // Play stays on the lock screen at least this long after a pause (the clock stands still while the tablet sleeps)

    private static PlayService live;
    private static boolean wanted, on;
    private static String name = "";
    private static Control control;

    private final Handler later = new Handler(Looper.getMainLooper());
    private final Runnable giveUp = this::quit;
    private MediaSession session;
    private PowerManager.WakeLock awake;
    private Bitmap picture;

    static void control(Control c) { control = c; }

    /** The page says what is playing. Pausing leaves the service up, so that it can be started again from the lock screen. */
    static void update(Context c, boolean playing, String title) {
        on = playing;
        name = title;
        if (live != null) { wanted = true; live.show(); }
        else if (playing && !wanted) { wanted = true; try { c.startForegroundService(new Intent(c, PlayService.class)); } catch (RuntimeException e) { wanted = false; throw e; } }
    }

    /** Nothing left to play, or the page is gone. Android closes the app if a service is stopped before it has shown its notification, so one still starting stops itself. */
    static void end(Control from) { if (from != control) return; wanted = on = false; if (live != null) live.quit(); }

    /** From here on this one is finished: a new loop starts a new service. */
    private void quit() { if (live == this) { live = null; wanted = false; } stopSelf(); }

    @Override public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("play", "Playing", NotificationManager.IMPORTANCE_LOW));
        awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "choirloops:play");
        awake.setReferenceCounted(false);
        Drawable d = getDrawable(R.mipmap.ic_launcher);
        picture = Bitmap.createBitmap(320, 320, Bitmap.Config.ARGB_8888);
        d.setBounds(0, 0, 320, 320);
        d.draw(new Canvas(picture));
        session = new MediaSession(this, "ChoirLoops");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { ask(true); }
            @Override public void onPause() { ask(false); }
            @Override public void onStop() { ask(false); }
        }, later);
        session.setActive(true);
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        live = this;
        show();                                                              // always first: Android insists on a notification straight away
        String what = intent == null ? null : intent.getAction();
        if (!wanted || END.equals(what)) { if (on) ask(false); quit(); }
        else if (PLAY.equals(what)) ask(true);
        else if (PAUSE.equals(what)) ask(false);
        return START_NOT_STICKY;
    }

    /** Passes a button press on to the page, which then reports back through update(). */
    private void ask(boolean play) {
        if (control == null) { quit(); return; }
        if (play && !on) awake.acquire(10_000);                                    // stay awake long enough for the page to start
        control.play(play);
    }

    private void show() {
        session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, name).putString(MediaMetadata.METADATA_KEY_ARTIST, "Choir Loops")
            .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, picture).build());
        session.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP)
            .setState(on ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1).build());
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "play").setSmallIcon(R.drawable.ic_note).setLargeIcon(picture).setContentTitle(name).setContentText(on ? "Playing" : "Paused")
            .setContentIntent(open).setDeleteIntent(press(END)).setOngoing(on).setShowWhen(false).setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, on ? R.drawable.ic_pause : R.drawable.ic_note), on ? "Pause" : "Play", press(on ? PAUSE : PLAY)).build())
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0)).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(1, n);
        later.removeCallbacks(giveUp);
        if (on) awake.acquire(6 * 60 * 60 * 1000L);                         // at most 6 hours, in case it is forgotten
        else { awake.release(); later.postDelayed(giveUp, PAUSED_FOR); }
    }

    private PendingIntent press(String what) { return PendingIntent.getService(this, 0, new Intent(this, PlayService.class).setAction(what), PendingIntent.FLAG_IMMUTABLE); }

    @Override public void onDestroy() {
        if (live == this) { live = null; wanted = false; }
        later.removeCallbacksAndMessages(null);
        session.release();
        awake.release();
        super.onDestroy();
    }
    @Override public void onTaskRemoved(Intent i) { if (on) ask(false); quit(); } // swiped away: stop
    @Override public IBinder onBind(Intent i) { return null; }
}
