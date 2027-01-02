package com.rmrdevworks.choirloops;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Map;

/** Shows the web app from inside the APK. Nothing is loaded from the internet. */
public class MainActivity extends Activity {
    /** A reserved address that never exists online; every request to it is answered from the APK. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final int PICK = 1;
    private static final Map<String, String> TYPES = Map.of("html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "mp3", "audio/mpeg", "flac", "audio/flac", "svg", "image/svg+xml", "png", "image/png");

    private WebView web;
    private ValueCallback<Uri[]> picking;
    private boolean playing;
    private String title = "";
    private final PlayService.Control control = this::press;
    private static long lastLoss = -60_000;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.night));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);                                      // only to read the recording the person picks
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false); // the page makes the sound, so it must not be put aside when the screen is off
        web.addJavascriptInterface(new Bridge(), "ChoirApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chooser());
        setContentView(web);
        PlayService.control(control);
        if (tooOld()) new AlertDialog.Builder(this).setMessage("This phone's system browser is too old for Choir Loops. Open the Play Store, update \"Android System WebView\" and \"Chrome\", then open this app again.").setPositiveButton("OK", null).show();
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** The web app needs version 94 or newer of the browser engine that Android updates through the Play Store. */
    private static boolean tooOld() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        try { return p != null && Integer.parseInt(p.versionName.split("\\.")[0]) < 94; } catch (RuntimeException e) { return false; }
    }

    /** The web app says when sound starts and stops, and what it is. */
    private class Bridge {
        @JavascriptInterface public void playing(boolean on, String name) {
            String title = name == null ? "" : name.substring(0, Math.min(60, name.length()));
            runOnUiThread(() -> { if (web != null && !isDestroyed()) setPlaying(on, title); });
        }
    }

    private void setPlaying(boolean on, String name) {
        if (on == playing && name.equals(title)) return;
        playing = on;
        title = name;
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (!on && name.isEmpty()) { PlayService.end(control); return; }     // nothing to start again
        try { PlayService.update(this, on, name); } catch (IllegalStateException e) { /* started from the background: it still plays while the screen is on */ }
    }

    /** Pause and Play on the lock screen. */
    private void press(boolean on) { if (web != null) web.evaluateJavascript("window.choirControl && window.choirControl(" + on + ")", null); }

    /** The page is going away: nothing can play or be started again. */
    private void silence() {
        playing = false;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        PlayService.end(control);
    }

    private class Client extends WebViewClient {
        /** If the system closes the page (very low memory), start again instead of crashing. Stored loops are kept. Twice in a row: give up. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v != web) return true;
            silence();
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
            boolean again = SystemClock.elapsedRealtime() - lastLoss < 60_000;
            lastLoss = SystemClock.elapsedRealtime();
            if (again) { Toast.makeText(MainActivity.this, "Choir Loops had to close. Close some other apps and open it again.", Toast.LENGTH_LONG).show(); finish(); } else recreate();
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!"https".equals(u.getScheme())) return null;                // blob: and data: are handled by the page itself
            String path = u.getPath() == null ? "" : u.getPath().replaceFirst("^/+", "");
            if (HOST.equals(u.getHost()) && !path.contains("..")) {
                try {
                    String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
                    if (type != null) return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, getAssets().open(path));
                } catch (IOException e) { /* not in the APK */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost())) return false;
            if ("https".equals(u.getScheme()) && r.hasGesture()) open(new Intent(Intent.ACTION_VIEW, u)); // credits links open in the browser
            return true;
        }
    }

    private class Chooser extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (picking != null) picking.onReceiveValue(null);
            picking = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"audio/*", "video/mp4", "application/ogg"});
            try { startActivityForResult(i, PICK); } catch (ActivityNotFoundException e) { picking = null; cb.onReceiveValue(null); }
            return true;
        }
    }

    private void open(Intent i) { try { startActivity(i); } catch (ActivityNotFoundException e) { /* no browser on this phone */ } }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != PICK || picking == null) return;
        Uri u = result == RESULT_OK && data != null ? data.getData() : null;
        // only files handed over by another app, never a path into this app's own storage
        picking.onReceiveValue(u != null && "content".equals(u.getScheme()) ? new Uri[] {u} : null);
        picking = null;
    }

    /** Back puts the app away without stopping the music. */
    @Override public void onBackPressed() { moveTaskToBack(true); }

    @Override protected void onDestroy() {
        silence();
        if (web != null) web.destroy();
        web = null;
        super.onDestroy();
    }
}
