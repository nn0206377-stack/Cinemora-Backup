package com.nexlink.cinemora;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.Gravity;
import android.view.WindowManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * CINEMORA 1.1.3 (versionCode 5): thin native shell around the
 * approved CINEMORA web client. The client is loaded from
 * https://cinemora-app.pages.dev/app/ — the Monetag-verified
 * domain, so the real Monetag ad tags (Vignette zone 12482252,
 * In-Page Push zone 12482253) run on the verified origin and can
 * serve. The same client is bundled in assets/www/index.html as
 * an offline fallback if the hosted copy cannot be reached.
 * The client talks to the CINEMORA backend over HTTPS for content,
 * settings and the forced-update check. Credit pass (24h) state is
 * kept by the client in localStorage (DomStorage on).
 *
 * Framework-only (no AndroidX), same no-Gradle build method as
 * GoFind: javac -> d8 -> aapt2 -> zipalign -> apksigner.
 */
public class MainActivity extends Activity {

    private static final int APP_BG = 0xFF05060F;
    private static final String APP_URL = "https://cinemora-app.pages.dev/app/";
    private static final String FALLBACK_URL = "file:///android_asset/www/index.html";
    private boolean usingFallback = false;

    private WebView webView;
    private FrameLayout root;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private FrameLayout adContainer;
    private WebView adWebView;
    private long adStartedAt = 0;
    private boolean adPageLoaded = false;
    private boolean adPageError = false;
    private TextView adCloseButton;
    private TextView adCountdownLabel;
    private final Handler adHandler = new Handler(Looper.getMainLooper());
    private Runnable adCountdownTick;
    /* Earn Credit ad is non-skippable for 30 seconds (Nishat):
       close button and phone back stay locked until the countdown
       ends. A failed load or the 60s failsafe always lets the
       user out, so nobody is trapped forever. */
    private static final long AD_COUNTDOWN_MS = 30000;
    private long adCountdownMs = AD_COUNTDOWN_MS;
    private boolean adAutoClose = false;
    private static final long AD_FAILSAFE_MS = 60000;
    private String pendingNotificationOpen = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Movie app: keep the screen awake while the app is open.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
        }

        root = new FrameLayout(this);
        root.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setBackgroundColor(APP_BG);
        setContentView(root);

        webView = new WebView(this);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView.setBackgroundColor(APP_BG);
        root.addView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT); // HTTP cache: instant repeat opens
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        // The bundled client (file://) must call the HTTPS backend.
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setLoadWithOverviewMode(false);
        settings.setUseWideViewPort(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        // Adsterra banner clicks open advertiser pages in a new
        // window: capture them and hand off to the system browser
        // (onCreateWindow below) instead of losing the tap.
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                applySystemBarAppearance();
                deliverNotificationOpen();
            }

            @Override
            public void onReceivedError(WebView view,
                                        android.webkit.WebResourceRequest request,
                                        android.webkit.WebResourceError error) {
                super.onReceivedError(view, request, error);
                // Hosted client unreachable (offline first run, DNS):
                // fall back to the bundled copy so the app still
                // opens. Ads simply will not fill offline and the
                // client's timeout grants credit anyway.
                if (request.isForMainFrame() && !usingFallback) {
                    usingFallback = true;
                    view.loadUrl(FALLBACK_URL);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                // The app itself stays inside: the hosted client on
                // the verified domain, plus the bundled fallback.
                if ("file".equals(scheme) || "about".equals(scheme)
                        || "data".equals(scheme) || "blob".equals(scheme)) {
                    return false;
                }
                if ("https".equals(scheme)
                        && "cinemora-app.pages.dev".equals(uri.getHost())
                        && uri.getPath() != null
                        && uri.getPath().startsWith("/app")) {
                    return false;
                }
                // Everything else (Update Now -> download website,
                // external links) opens in the system browser.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                // HTML5 video fullscreen.
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customViewCallback = callback;
                applyImmersive(true);
                // Proper movie fullscreen: rotate to landscape.
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                view.setBackgroundColor(Color.BLACK);
                root.addView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));
                webView.setVisibility(View.GONE);
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog,
                    boolean isUserGesture, android.os.Message resultMsg) {
                WebView popup = new WebView(MainActivity.this);
                popup.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v,
                            WebResourceRequest request) {
                        try {
                            startActivity(new Intent(Intent.ACTION_VIEW,
                                    request.getUrl()));
                        } catch (Exception ignored) {
                        }
                        return true;
                    }
                });
                WebView.WebViewTransport transport =
                        (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(popup);
                resultMsg.sendToTarget();
                return true;
            }

            @Override
            public void onHideCustomView() {
                applyImmersive(false);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                if (customView == null) return;
                root.removeView(customView);
                customView = null;
                webView.setVisibility(View.VISIBLE);
                if (customViewCallback != null) {
                    customViewCallback.onCustomViewHidden();
                    customViewCallback = null;
                }
            }
        });

        // Native bridge (window.CinemoraNative): reports the shell's
        // real version so the forced-update check compares correctly.
        webView.addJavascriptInterface(new CinemoraBridge(), "CinemoraNative");

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent,
                                        String contentDisposition, String mimeType,
                                        long contentLength) {
                try {
                    DownloadManager.Request req =
                            new DownloadManager.Request(Uri.parse(url));
                    req.setMimeType(mimeType);
                    req.addRequestHeader("User-Agent", userAgent);
                    req.setNotificationVisibility(
                            DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    String name = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    req.setDestinationInExternalPublicDir(
                            Environment.DIRECTORY_DOWNLOADS, name);
                    DownloadManager dm =
                            (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    if (dm != null) dm.enqueue(req);
                } catch (Exception ignored) {
                }
            }
        });

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(
                    new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1001);
        }

        // Notifications: channels + periodic new-upload check.
        // Denied permission just means no notifications; app works.
        Notify.ensureChannels(this);
        Notify.scheduleContentCheck(this);
        root.postDelayed(() -> Notify.runCheckNow(MainActivity.this), 4000); // deferred: never slow opening
        if (getIntent() != null) {
            pendingNotificationOpen =
                    getIntent().getStringExtra(Notify.EXTRA_OPEN);
        }

        webView.loadUrl(APP_URL);
    }

    public class CinemoraBridge {
        @JavascriptInterface
        public void openDirectAd(final String url) {
            runOnUiThread(() -> { adAutoClose = false; openDirectAdView(url, AD_COUNTDOWN_MS); });
        }

        /** Play ad: same real Direct Link view, shorter countdown. */
        @JavascriptInterface
        public void openDirectAdSecs(final String url, final long secs) {
            long ms = Math.max(3000, Math.min(60000, secs * 1000));
            runOnUiThread(() -> { adAutoClose = false; openDirectAdView(url, ms); });
        }

        /** Play ad auto-finish: closes itself when the countdown
            ends so the video starts with no Continue/close tap.
            Credit ad keeps manual close + Claim. */
        @JavascriptInterface
        public void openPlayAd(final String url, final long secs) {
            long ms = Math.max(3000, Math.min(60000, secs * 1000));
            runOnUiThread(() -> { adAutoClose = true; openDirectAdView(url, ms); });
        }

        /** Client claimed credit: alarm at the exact expiry moment. */
        @JavascriptInterface
        public void scheduleCreditNotification(long expiryMs) {
            Notify.scheduleCreditExpiry(MainActivity.this, expiryMs);
        }

        /** Credit reset/invalidated: no expiry reminder. */
        @JavascriptInterface
        public void cancelCreditNotification() {
            Notify.cancelCreditExpiry(MainActivity.this);
        }

        /** Player fullscreen: hide status + navigation bars (immersive). */
        @JavascriptInterface
        public void setImmersive(final boolean on) {
            runOnUiThread(() -> applyImmersive(on));
        }

        /** Player fullscreen: lock landscape / unlock on exit. */
        @JavascriptInterface
        public void setLandscape(final boolean on) {
            runOnUiThread(() -> setRequestedOrientation(on
                    ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                return getPackageManager()
                        .getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }
    
        /** Profile Notifications row: permission currently on? */
        @JavascriptInterface
        public boolean areNotificationsEnabled() {
            try {
                NotificationManager nm = (NotificationManager)
                        getSystemService(NOTIFICATION_SERVICE);
                return nm != null && nm.areNotificationsEnabled();
            } catch (Exception e) {
                return false;
            }
        }

        /** Profile Notifications row tap: system settings page. */
        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    } else {
                        i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        i.setData(Uri.parse("package:" + getPackageName()));
                    }
                    startActivity(i);
                } catch (Exception ignored) {
                }
            });
        }


        /** Battery/background hint tap: battery optimisation settings. */
        @JavascriptInterface
        public void openBatterySettings() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(
                            Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                } catch (Exception e) {
                    try {
                        Intent i = new Intent(
                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        i.setData(Uri.parse("package:" + getPackageName()));
                        startActivity(i);
                    } catch (Exception ignored) {
                    }
                }
            });
        }
    }

    /**
     * Monetag Direct Link ad page in its own in-app WebView, with a
     * non-skippable 30-second countdown: the close button is disabled
     * and the phone back button is ignored until the countdown ends,
     * so the ad cannot be cut short. Safety exits: a main-frame load
     * error closes immediately (client shows error + Retry, no
     * credit), and a 60-second failsafe force-unlocks/closes if
     * anything hangs. Closing reports whether a page actually
     * finished loading and how long it was open.
     */
    private void openDirectAdView(String url, long countdownMs) {
        adCountdownMs = countdownMs;
        if (adContainer != null || url == null || !url.startsWith("https://")) {
            notifyDirectAdResult(false, 0);
            return;
        }
        adStartedAt = System.currentTimeMillis();
        adPageLoaded = false;
        adPageError = false;

        adContainer = new FrameLayout(this);
        adContainer.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        adContainer.setBackgroundColor(Color.BLACK);

        adWebView = new WebView(this);
        adWebView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WebSettings adSettings = adWebView.getSettings();
        adSettings.setJavaScriptEnabled(true);
        adSettings.setDomStorageEnabled(true);
        adSettings.setLoadWithOverviewMode(true);
        adSettings.setUseWideViewPort(true);
        adSettings.setBuiltInZoomControls(false);
        adSettings.setDisplayZoomControls(false);
        adSettings.setMediaPlaybackRequiresUserGesture(false);
        adSettings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        adWebView.setWebChromeClient(new WebChromeClient());
        adWebView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String finishedUrl) {
                super.onPageFinished(view, finishedUrl);
                if (!adPageError) adPageLoaded = true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        android.webkit.WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame()) {
                    adPageError = true;
                    adPageLoaded = false;
                    // Failed load: never trap the user in the countdown.
                    closeDirectAdView();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                // Advertiser redirects stay in the ad view; app-store /
                // intent escapes are swallowed so the user is never trapped
                // outside the app and back always returns here.
                return !("https".equals(scheme) || "http".equals(scheme)
                        || "about".equals(scheme) || "data".equals(scheme)
                        || "blob".equals(scheme));
            }
        });
        adContainer.addView(adWebView);

        float density = getResources().getDisplayMetrics().density;
        int size = (int) (48 * density);

        adCountdownLabel = new TextView(this);
        adCountdownLabel.setTextColor(Color.WHITE);
        adCountdownLabel.setTextSize(15);
        adCountdownLabel.setGravity(Gravity.CENTER);
        adCountdownLabel.setBackgroundColor(0xAA000000);
        int pad = (int) (12 * density);
        adCountdownLabel.setPadding(pad, pad / 2, pad, pad / 2);
        FrameLayout.LayoutParams countParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, size);
        countParams.gravity = Gravity.TOP | Gravity.START;
        countParams.topMargin = size / 2;
        countParams.leftMargin = size / 3;
        adCountdownLabel.setLayoutParams(countParams);
        adContainer.addView(adCountdownLabel);

        adCloseButton = new TextView(this);
        adCloseButton.setText("✕");
        adCloseButton.setTextColor(Color.WHITE);
        adCloseButton.setTextSize(22);
        adCloseButton.setGravity(Gravity.CENTER);
        adCloseButton.setBackgroundColor(0xAA000000);
        FrameLayout.LayoutParams closeParams = new FrameLayout.LayoutParams(size, size);
        closeParams.gravity = Gravity.TOP | Gravity.END;
        closeParams.topMargin = size / 2;
        closeParams.rightMargin = size / 3;
        adCloseButton.setLayoutParams(closeParams);
        adCloseButton.setOnClickListener(v -> {
            if (adCountdownFinished()) closeDirectAdView();
        });
        adContainer.addView(adCloseButton);

        root.addView(adContainer);
        startAdCountdown();
        adWebView.loadUrl(url);
    }

    private boolean adCountdownFinished() {
        return adPageError
                || System.currentTimeMillis() - adStartedAt >= adCountdownMs;
    }

    private void startAdCountdown() {
        adCountdownTick = new Runnable() {
            @Override
            public void run() {
                if (adContainer == null) return;
                long elapsed = System.currentTimeMillis() - adStartedAt;
                if (elapsed >= AD_FAILSAFE_MS) {
                    // Hard failsafe: never trap the user.
                    closeDirectAdView();
                    return;
                }
                long remainMs = adCountdownMs - elapsed;
                if (remainMs > 0) {
                    long secs = (remainMs + 999) / 1000;
                    if (adCountdownLabel != null) {
                        adCountdownLabel.setText("Ad \u00B7 " + secs + "s");
                    }
                    if (adCloseButton != null) {
                        adCloseButton.setEnabled(false);
                        adCloseButton.setAlpha(0.35f);
                    }
                    adHandler.postDelayed(this, 200);
                } else {
                    if (adAutoClose) { closeDirectAdView(); return; }
                    if (adCountdownLabel != null) {
                        adCountdownLabel.setText("You can close now");
                    }
                    if (adCloseButton != null) {
                        adCloseButton.setEnabled(true);
                        adCloseButton.setAlpha(1f);
                    }
                    // Keep ticking so the 60s failsafe still applies.
                    adHandler.postDelayed(this, 1000);
                }
            }
        };
        adHandler.post(adCountdownTick);
    }

    private void closeDirectAdView() {
        if (adContainer == null) return;
        if (adCountdownTick != null) {
            adHandler.removeCallbacks(adCountdownTick);
            adCountdownTick = null;
        }
        adCloseButton = null;
        adCountdownLabel = null;
        long elapsed = Math.max(0, System.currentTimeMillis() - adStartedAt);
        boolean loaded = adPageLoaded && !adPageError;
        if (adWebView != null) {
            adWebView.stopLoading();
            adWebView.destroy();
            adWebView = null;
        }
        root.removeView(adContainer);
        adContainer = null;
        notifyDirectAdResult(loaded, elapsed);
    }

    private void notifyDirectAdResult(boolean loaded, long elapsedMs) {
        if (webView == null) return;
        webView.evaluateJavascript(
                "(function(){try{if(window.__cinemoraDirectAdResult)"
                        + "window.__cinemoraDirectAdResult(" + loaded + "," + elapsedMs + ")}catch(e){}})()",
                null);
    }

    /** Immersive movie fullscreen: status + navigation bars hidden,
        swipe from edge reveals them briefly; restored on exit. */
    private void applyImmersive(boolean on) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                if (on) {
                    c.setSystemBarsBehavior(
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    c.hide(WindowInsets.Type.statusBars()
                            | WindowInsets.Type.navigationBars());
                } else {
                    c.show(WindowInsets.Type.statusBars()
                            | WindowInsets.Type.navigationBars());
                }
            }
        } else {
            View decor = getWindow().getDecorView();
            int flags = decor.getSystemUiVisibility();
            if (on) {
                flags |= View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            } else {
                flags &= ~(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
            }
            decor.setSystemUiVisibility(flags);
        }
    }

    /** Bar-icon colour follows the web client's theme (dark default). */
    private void applySystemBarAppearance() {
        if (webView == null) return;
        webView.evaluateJavascript(
                "(function(){try{return document.documentElement.getAttribute('data-theme')||''}catch(e){return ''}})()",
                value -> {
                    boolean light = value != null && value.contains("light");
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        WindowInsetsController c = getWindow().getInsetsController();
                        if (c != null) {
                            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                            c.setSystemBarsAppearance(light ? mask : 0, mask);
                        }
                    } else {
                        View decor = getWindow().getDecorView();
                        int flags = decor.getSystemUiVisibility();
                        flags |= View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
                        if (light) {
                            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                            }
                        } else {
                            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                            }
                        }
                        decor.setSystemUiVisibility(flags);
                    }
                });
    }

    @Override
    public void onBackPressed() {
        if (adContainer != null) {
            // Non-skippable countdown: back is ignored until it ends
            // (a load error closes the ad by itself).
            if (adCountdownFinished()) closeDirectAdView();
            return;
        }
        if (customView != null) {
            // Leave fullscreen video first.
            if (webView != null) {
                webView.evaluateJavascript(
                        "(function(){try{if(document.fullscreenElement)document.exitFullscreen()}catch(e){}})()",
                        null);
            }
            return;
        }
        // Step-by-step in-app back: the client owns a navigation
        // stack (player -> detail -> previous screen -> home) and
        // reports whether it handled this press. Only when it says
        // false (already at root home) does the app exit.
        if (webView != null) {
            webView.evaluateJavascript(
                    "(function(){try{return !!(window.__cinemoraBack && window.__cinemoraBack())}catch(e){return false}})()",
                    value -> {
                        if (!"true".equals(value)) {
                            finish();
                        }
                    });
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        pendingNotificationOpen = intent.getStringExtra(Notify.EXTRA_OPEN);
        deliverNotificationOpen();
    }

    /** Notification tap: tell the client where to land. */
    private void deliverNotificationOpen() {
        if (pendingNotificationOpen == null || webView == null) return;
        String kind = pendingNotificationOpen;
        pendingNotificationOpen = null;
        webView.evaluateJavascript(
                "(function(){try{if(window.__cinemoraOpenFromNotification)"
                        + "window.__cinemoraOpenFromNotification('"
                        + kind.replace("'", "") + "')}catch(e){}})()",
                null);
    }

    @Override
    protected void onPause() {
        if (adWebView != null) adWebView.onPause();
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (adWebView != null) adWebView.onResume();
        if (webView != null) {
            webView.onResume();
            applySystemBarAppearance();
        }
    }

    @Override
    protected void onDestroy() {
        if (adWebView != null) {
            adWebView.destroy();
            adWebView = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
