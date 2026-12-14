package com.nexlink.cinemora;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Periodic background check (every ~15 min) for app updates and
 * new uploads. Update check: if the backend has an active forced
 * update newer than the installed version, post one phone
 * notification per version (remembered, no spam) so users learn
 * about updates without opening the app. Tap opens the app,
 * which shows the forced-update warning / download link.
 * New uploads: Compares the backend
 * catalog against the signature stored on this device
 * (titleId:episodeCount:maxEpisodeId per title). A brand-new title
 * or a title that gained episodes posts one notification. The very
 * first run only saves a baseline, so existing content never spams.
 */
public class ContentCheckJob extends JobService {

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try {
                checkUpdate();
            } catch (Exception ignored) {
            }
            try {
                check();
            } catch (Exception ignored) {
            } finally {
                jobFinished(params, false);
            }
        }).start();
        return true; // work continues on the background thread
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false;
    }

    private void check() throws Exception {
        HttpURLConnection conn =
                (HttpURLConnection) new URL(Notify.CONTENT_API).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(20000);
        conn.setRequestProperty("Accept", "application/json");
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(
                conn.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
        } finally {
            conn.disconnect();
        }

        JSONArray titles = new JSONObject(sb.toString()).optJSONArray("titles");
        if (titles == null) return;

        Map<String, String> current = new HashMap<>();
        Map<String, String> names = new HashMap<>();
        for (int i = 0; i < titles.length(); i++) {
            JSONObject t = titles.optJSONObject(i);
            if (t == null) continue;
            String id = String.valueOf(t.optLong("id", -1));
            JSONArray eps = t.optJSONArray("episodes");
            int epCount = eps == null ? 0 : eps.length();
            long maxEpId = 0;
            for (int j = 0; j < epCount; j++) {
                JSONObject e = eps.optJSONObject(j);
                if (e != null) maxEpId = Math.max(maxEpId, e.optLong("id", 0));
            }
            current.put(id, epCount + ":" + maxEpId);
            names.put(id, t.optString("title", "New on CINEMORA"));
        }

        SharedPreferences prefs =
                getSharedPreferences(Notify.PREFS, MODE_PRIVATE);
        String stored = prefs.getString(Notify.KEY_SEEN_CONTENT, null);

        StringBuilder sig = new StringBuilder();
        for (Map.Entry<String, String> e : current.entrySet()) {
            if (sig.length() > 0) sig.append(';');
            sig.append(e.getKey()).append('=').append(e.getValue());
        }
        prefs.edit().putString(Notify.KEY_SEEN_CONTENT, sig.toString()).apply();

        if (stored == null) return; // first run: baseline silently

        Map<String, String> seen = new HashMap<>();
        if (!stored.isEmpty()) {
            for (String part : stored.split(";")) {
                int eq = part.indexOf('=');
                if (eq > 0) seen.put(part.substring(0, eq), part.substring(eq + 1));
            }
        }

        String newestTitle = null;
        boolean newEpisode = false;
        int freshCount = 0;
        for (Map.Entry<String, String> e : current.entrySet()) {
            String before = seen.get(e.getKey());
            if (before == null) {
                freshCount++;
                if (newestTitle == null) {
                    newestTitle = names.get(e.getKey());
                    newEpisode = false;
                }
            } else if (!before.equals(e.getValue())) {
                freshCount++;
                if (newestTitle == null) {
                    newestTitle = names.get(e.getKey());
                    newEpisode = true;
                }
            }
        }
        if (freshCount == 0 || newestTitle == null) return;

        String title = newEpisode
                ? "New episode on CINEMORA" : "New on CINEMORA";
        String text = freshCount > 1
                ? newestTitle + " and " + (freshCount - 1) + " more just added. Tap to watch."
                : newestTitle + " just added. Tap to watch.";
        Notify.post(this, Notify.CHANNEL_CONTENT, Notify.ID_CONTENT,
                title, text, Notify.OPEN_HOME);
    }

    private String fetch(String url) throws Exception {
        HttpURLConnection conn =
                (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(20000);
        conn.setRequestProperty("Accept", "application/json");
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(
                conn.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
        } finally {
            conn.disconnect();
        }
        return sb.toString();
    }

    /** Numeric dotted-version compare: >0 if a is newer than b. */
    static int compareVersions(String a, String b) {
        String[] pa = a.trim().split("\\.");
        String[] pb = b.trim().split("\\.");
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            int va = i < pa.length ? parsePart(pa[i]) : 0;
            int vb = i < pb.length ? parsePart(pb[i]) : 0;
            if (va != vb) return va - vb;
        }
        return 0;
    }

    private static int parsePart(String p) {
        StringBuilder digits = new StringBuilder();
        for (int i = 0; i < p.length(); i++) {
            char c = p.charAt(i);
            if (Character.isDigit(c)) digits.append(c);
            else break;
        }
        try {
            return digits.length() == 0 ? 0 : Integer.parseInt(digits.toString());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private void checkUpdate() throws Exception {
        JSONObject settings = new JSONObject(fetch(Notify.SETTINGS_API));
        JSONObject update = settings.optJSONObject("update");
        if (update == null || !update.optBoolean("active", false)) return;
        String latest = update.optString("version", "").trim();
        if (latest.isEmpty()) return;
        String installed;
        try {
            installed = getPackageManager()
                    .getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return;
        }
        if (installed == null || compareVersions(latest, installed) <= 0) return;

        SharedPreferences prefs =
                getSharedPreferences(Notify.PREFS, MODE_PRIVATE);
        if (latest.equals(prefs.getString(Notify.KEY_NOTIFIED_UPDATE, ""))) {
            return; // already notified for this version: no spam
        }
        String whatsNew = update.optString("whatsNew", "").trim();
        Bitmap poster = Notify.downloadPoster(update.optString("posterUrl", ""));
        Notify.postUpdate(this, latest, whatsNew, poster);
        prefs.edit().putString(Notify.KEY_NOTIFIED_UPDATE, latest).apply();
    }

}
