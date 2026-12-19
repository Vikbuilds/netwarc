package app.netwarc;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.nfc.NdefMessage;
import android.nfc.NdefRecord;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.nfc.tech.Ndef;
import android.nfc.tech.NdefFormatable;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** NetwArc prototype: the clickable app, wrapped in a native shell with real NFC writing. */
public class MainActivity extends Activity {
    private static final int FILE_REQ = 41;
    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private NfcAdapter nfc;
    private volatile String pendingUrl;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#F3F3F0"));
        w.setNavigationBarColor(Color.parseColor("#F3F3F0"));
        if (Build.VERSION.SDK_INT >= 23) w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);
        web.setBackgroundColor(Color.parseColor("#F3F3F0"));
        web.addJavascriptInterface(new Bridge(), "NWNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith("file://")) return false;
                openExternal(url);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = p.getAcceptTypes();
                String t = (types != null && types.length > 0 && types[0] != null && types[0].length() > 0 && !types[0].startsWith(".")) ? types[0] : "*/*";
                i.setType(t);
                try { startActivityForResult(Intent.createChooser(i, "Choose a file"), FILE_REQ); }
                catch (ActivityNotFoundException e) { fileCb = null; return false; }
                return true;
            }
        });
        setContentView(web);
        nfc = NfcAdapter.getDefaultAdapter(this);
        if (b != null) web.restoreState(b); else web.loadUrl("file:///android_asset/index.html");
    }

    private void openExternal(String url) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) { js("NW.toast('No app found to open this link')"); }
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript(code, null); } });
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == FILE_REQ && fileCb != null) {
            Uri[] r = null;
            if (res == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount(); r = new Uri[n];
                    for (int k = 0; k < n; k++) r[k] = data.getClipData().getItemAt(k).getUri();
                } else if (data.getData() != null) r = new Uri[]{ data.getData() };
            }
            fileCb.onReceiveValue(r); fileCb = null; return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(function(){try{if(document.querySelector('#tour.on')){NW.ACT.tourEnd();return 1}if(document.querySelector('#sheet.on')){NW.closeSheet();return 1}if(NW.canBack()){NW.back();return 1}if(NW.cur()!=='pulse'){NW.tab('pulse');return 1}}catch(e){}return 0})()",
            new ValueCallback<String>() { public void onReceiveValue(String v) { if (!"1".equals(v)) MainActivity.super.onBackPressed(); } });
    }

    @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }
    @Override protected void onPause() { super.onPause(); stopNfc(); }

    /* ---------- real NFC: write your share link to a blank card or tag ---------- */
    private void startNfc() {
        if (nfc == null) { js("NW.closeSheet();NW.toast('This phone has no NFC')"); return; }
        if (!nfc.isEnabled()) { js("NW.toast('Turn on NFC in Settings, then try again')"); openNfcSettings(); return; }
        nfc.enableReaderMode(this, new NfcAdapter.ReaderCallback() {
            public void onTagDiscovered(Tag tag) { write(tag); }
        }, NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_NFC_B | NfcAdapter.FLAG_READER_NFC_F | NfcAdapter.FLAG_READER_NFC_V | NfcAdapter.FLAG_READER_NO_PLATFORM_SOUNDS, null);
    }
    private void stopNfc() { if (nfc != null) try { nfc.disableReaderMode(this); } catch (Exception ignored) {} }
    private void openNfcSettings() { try { startActivity(new Intent(android.provider.Settings.ACTION_NFC_SETTINGS)); } catch (Exception ignored) {} }

    private void write(Tag tag) {
        String url = pendingUrl; if (url == null) return;
        NdefMessage msg = new NdefMessage(new NdefRecord[]{ NdefRecord.createUri(url) });
        String result;
        try {
            Ndef ndef = Ndef.get(tag);
            if (ndef != null) {
                ndef.connect();
                if (!ndef.isWritable()) result = "This card is locked and can’t be written";
                else if (ndef.getMaxSize() < msg.toByteArray().length) result = "This card is too small for the link";
                else { ndef.writeNdefMessage(msg); result = "OK"; }
                ndef.close();
            } else {
                NdefFormatable f = NdefFormatable.get(tag);
                if (f != null) { f.connect(); f.format(msg); f.close(); result = "OK"; }
                else result = "This tag type isn’t supported";
            }
        } catch (Exception e) { result = "Couldn’t write. Hold the card still and try again"; }
        if ("OK".equals(result)) {
            pendingUrl = null;
            runOnUiThread(new Runnable() { public void run() { stopNfc(); } });
            js("NW.closeSheet();NW.toast('Card written. Tap it on any phone to test.')");
        } else js("NW.toast(" + quote(result) + ")");
    }
    private static String quote(String s) { return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"; }

    class Bridge {
        @JavascriptInterface public void writeNfc(final String url) {
            pendingUrl = url;
            runOnUiThread(new Runnable() { public void run() { startNfc(); } });
        }
        @JavascriptInterface public void cancelNfc() {
            pendingUrl = null;
            runOnUiThread(new Runnable() { public void run() { stopNfc(); } });
        }
        @JavascriptInterface public boolean hasNfc() { return nfc != null; }
    }
}
