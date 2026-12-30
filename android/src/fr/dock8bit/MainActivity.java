package fr.dock8bit;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.*;
import java.util.HashMap;

/** Coque Android : une WebView plein écran qui sert l'interface depuis les assets, sans accès réseau. */
public class MainActivity extends Activity {
  private static final String HOST = "appassets.androidplatform.net";
  private WebView web;
  private ValueCallback<Uri[]> pick;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this);
    web.setBackgroundColor(Color.BLACK);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true);
    s.setTextZoom(100);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r.getUrl()); }
      /* API 24, absente du SDK 23 utilise pour compiler */ public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (pick != null) pick.onReceiveValue(null);
        pick = cb;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { startActivityForResult(i, 1); } catch (Exception e) { pick = null; cb.onReceiveValue(null); }
        return true;
      }
    });
    setContentView(web);
    immersive();
    web.loadUrl("https://" + HOST + "/index.html");
  }

  private WebResourceResponse serve(Uri u) {
    if (!HOST.equals(u.getHost())) return "blob".equals(u.getScheme()) || "data".equals(u.getScheme()) ? null : status(403);
    String p = u.getPath(), t = "application/octet-stream";
    if (p == null || p.equals("/")) p = "/index.html";
    if (p.endsWith(".html")) t = "text/html"; else if (p.endsWith(".js")) t = "text/javascript"; else if (p.endsWith(".css")) t = "text/css";
    else if (p.endsWith(".wasm")) t = "application/wasm"; else if (p.endsWith(".woff2")) t = "font/woff2";
    try { return new WebResourceResponse(t, t.startsWith("text") ? "utf-8" : null, getAssets().open("www" + p)); } catch (IOException e) { return status(404); }
  }
  private static WebResourceResponse status(int c) {
    return new WebResourceResponse("text/plain", "utf-8", c, "Error", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
  }

  @Override protected void onActivityResult(int q, int r, Intent d) {
    if (q != 1 || pick == null) return;
    Uri[] u = null;
    if (r == RESULT_OK && d != null) {
      if (d.getClipData() != null) { u = new Uri[d.getClipData().getItemCount()]; for (int i = 0; i < u.length; i++) u[i] = d.getClipData().getItemAt(i).getUri(); }
      else if (d.getData() != null) u = new Uri[] { d.getData() };
    }
    pick.onReceiveValue(u); pick = null;
  }

  @Override public void onBackPressed() {
    web.evaluateJavascript("window.dockBack?dockBack():false", new ValueCallback<String>() {
      @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
    });
  }
  private void immersive() {
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
      | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) immersive(); }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
