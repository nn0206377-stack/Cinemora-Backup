package com.nexlink.cinemora;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.text.Html;
import android.os.Build;

/**
 * Phone notifications without Firebase:
 *  - Credit expiry: an on-device alarm set when credit is claimed,
 *    firing at the exact 24h expiry moment.
 *  - New uploads + app updates: a periodic JobScheduler check
 *    (every ~15 minutes, network required) against the backend
 *    public content/settings APIs, so an update notification
 *    arrives without opening the app.
 * Both post local notifications; tapping opens the app.
 */
public final class Notify {
    static final String CHANNEL_CREDIT = "cinemora_credit";
    static final String CHANNEL_CONTENT = "cinemora_content";
    static final String CHANNEL_UPDATE = "cinemora_update";
    static final int ID_CREDIT = 1001;
    static final int ID_CONTENT = 1002;
    static final int ID_UPDATE = 1003;
    private static final int JOB_CONTENT_CHECK = 2001;
    private static final int JOB_CHECK_NOW = 2002;
    static final long CHECK_PERIOD_MS = 15L * 60L * 1000L;
    private static final int REQ_CREDIT_ALARM = 3001;
    static final String PREFS = "cinemora_notify";
    static final String KEY_CREDIT_EXPIRY = "credit_expiry_ms";
    static final String KEY_SEEN_CONTENT = "seen_content_sig";
    static final String KEY_NOTIFIED_UPDATE = "notified_update_version";
    static final String EXTRA_OPEN = "cinemora_open";
    static final String OPEN_EARN_CREDIT = "earn_credit";
    static final String OPEN_HOME = "home";
    static final String OPEN_UPDATE = "update";
    static final String CONTENT_API =
            "https://cinemora-server.talkspace-nishat.workers.dev/api/content";
    static final String SETTINGS_API =
            "https://cinemora-server.talkspace-nishat.workers.dev/api/settings";

    private Notify() {}

    static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel credit = new NotificationChannel(
                CHANNEL_CREDIT, "Credit reminders",
                NotificationManager.IMPORTANCE_DEFAULT);
        credit.setDescription("Tells you when your 24-hour credit expires");
        nm.createNotificationChannel(credit);
        NotificationChannel content = new NotificationChannel(
                CHANNEL_CONTENT, "New uploads",
                NotificationManager.IMPORTANCE_DEFAULT);
        content.setDescription("New movies, anime and episodes on CINEMORA");
        nm.createNotificationChannel(content);
        NotificationChannel update = new NotificationChannel(
                CHANNEL_UPDATE, "App updates",
                NotificationManager.IMPORTANCE_HIGH);
        update.setDescription("Tells you when a new CINEMORA version is published");
        nm.createNotificationChannel(update);
    }

    private static PendingIntent openAppIntent(Context ctx, String open, int req) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        i.putExtra(EXTRA_OPEN, open);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(ctx, req, i, flags);
    }

    static void post(Context ctx, String channel, int id, String title,
                     String text, String open) {
        ensureChannels(ctx);
        NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(ctx, channel)
                : new Notification.Builder(ctx);
        b.setSmallIcon(smallIcon(ctx))
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setAutoCancel(true)
                .setContentIntent(openAppIntent(ctx, open, id));
        Bitmap logo = logoBitmap(ctx);
        if (logo != null) b.setLargeIcon(logo);
        try {
            nm.notify(id, b.build());
        } catch (Exception ignored) {
            // Permission denied or notifications off: app still works.
        }
    }


    /**
     * Update notification, Nishat's design: update poster on the
     * left (large icon), bold "UPDATE NOW!" beside it, version +
     * what's-new below; expanded view shows the poster big
     * (BigPictureStyle). Falls back to the app logo when no
     * poster is set or the download failed.
     */
    static void postUpdate(Context ctx, String version, String whatsNew,
                           Bitmap poster) {
        ensureChannels(ctx);
        NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Bitmap large = poster;
        if (large == null) large = logoBitmap(ctx);
        String body = "CINEMORA v" + version + " is ready."
                + (whatsNew == null || whatsNew.isEmpty() ? "" : " " + whatsNew);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(ctx, CHANNEL_UPDATE)
                : new Notification.Builder(ctx);
        b.setSmallIcon(smallIcon(ctx))
                .setContentTitle(Html.fromHtml("<b>UPDATE NOW!</b>",
                        Html.FROM_HTML_MODE_LEGACY))
                .setContentText(body)
                .setAutoCancel(true)
                .setContentIntent(openAppIntent(ctx, OPEN_UPDATE, ID_UPDATE));
        if (large != null) b.setLargeIcon(large);
        if (poster != null) {
            b.setStyle(new Notification.BigPictureStyle()
                    .bigPicture(poster)
                    .bigLargeIcon((Bitmap) null)
                    .setBigContentTitle(Html.fromHtml("<b>UPDATE NOW!</b>",
                            Html.FROM_HTML_MODE_LEGACY))
                    .setSummaryText(body));
        } else {
            b.setStyle(new Notification.BigTextStyle().bigText(body));
        }
        try {
            nm.notify(ID_UPDATE, b.build());
        } catch (Exception ignored) {
        }
    }


    /** Full-colour CINEMORA logo for the large icon slot. */
    static Bitmap logoBitmap(Context ctx) {
        int icon = ctx.getResources().getIdentifier(
                "ic_launcher", "mipmap", ctx.getPackageName());
        if (icon == 0) return null;
        try {
            return BitmapFactory.decodeResource(ctx.getResources(), icon);
        } catch (Exception ignored) {
            return null;
        }
    }

    /** Proper status-bar small icon (adaptive launcher icons can
     *  render blank / be dropped as small icons on some phones). */
    static int smallIcon(Context ctx) {
        int id = ctx.getResources().getIdentifier(
                "ic_stat_cinemora", "drawable", ctx.getPackageName());
        return id != 0 ? id : android.R.drawable.stat_notify_more;
    }

    /** Download update poster; null on any failure (logo fallback). */
    static Bitmap downloadPoster(String posterUrl) {
        if (posterUrl == null || posterUrl.trim().isEmpty()) return null;
        String url = posterUrl.trim();
        if (url.startsWith("/")) {
            url = "https://cinemora-server.talkspace-nishat.workers.dev" + url;
        }
        if (!url.startsWith("https://")) return null;
        java.net.HttpURLConnection conn = null;
        try {
            conn = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(20000);
            try (java.io.InputStream in = conn.getInputStream()) {
                Bitmap bmp = BitmapFactory.decodeStream(in);
                if (bmp == null) return null;
                int max = 1024, w = bmp.getWidth(), h = bmp.getHeight();
                if (w > max || h > max) {
                    float scale = (float) max / Math.max(w, h);
                    bmp = Bitmap.createScaledBitmap(bmp,
                            Math.max(1, Math.round(w * scale)),
                            Math.max(1, Math.round(h * scale)), true);
                }
                return bmp;
            }
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }


    /* ---- credit expiry alarm ---- */

    static void scheduleCreditExpiry(Context ctx, long expiryMs) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (expiryMs <= System.currentTimeMillis()) {
            prefs.edit().remove(KEY_CREDIT_EXPIRY).apply();
            cancelCreditAlarm(ctx);
            return;
        }
        prefs.edit().putLong(KEY_CREDIT_EXPIRY, expiryMs).apply();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = creditAlarmIntent(ctx);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    && am.canScheduleExactAlarms()) {
                am.setExactAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP, expiryMs, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, expiryMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, expiryMs, pi);
            }
        } catch (Exception ignored) {
        }
    }

    static void cancelCreditExpiry(Context ctx) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().remove(KEY_CREDIT_EXPIRY).apply();
        cancelCreditAlarm(ctx);
    }

    private static void cancelCreditAlarm(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(creditAlarmIntent(ctx));
    }

    private static PendingIntent creditAlarmIntent(Context ctx) {
        Intent i = new Intent(ctx, CreditAlarmReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, REQ_CREDIT_ALARM, i, flags);
    }

    /* ---- periodic new-upload check ---- */

    static void scheduleContentCheck(Context ctx) {
        JobScheduler js =
                (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        // IMPORTANT: re-scheduling a periodic job resets its timer.
        // Doing it on every app open (old behaviour) meant the check
        // could be postponed forever. Only (re)schedule when missing
        // or when the period changed (e.g. old 3h job from <=1.1.5).
        try {
            JobInfo existing = js.getPendingJob(JOB_CONTENT_CHECK);
            if (existing != null && existing.isPeriodic()
                    && existing.getIntervalMillis() == CHECK_PERIOD_MS) {
                return;
            }
        } catch (Exception ignored) {
        }
        JobInfo job = new JobInfo.Builder(
                JOB_CONTENT_CHECK,
                new ComponentName(ctx, ContentCheckJob.class))
                .setPeriodic(CHECK_PERIOD_MS, 5L * 60L * 1000L)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build();
        try {
            js.schedule(job);
        } catch (Exception ignored) {
        }
    }

    /** One-time check ASAP (app open / after update install). */
    static void runCheckNow(Context ctx) {
        JobScheduler js =
                (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        JobInfo job = new JobInfo.Builder(
                JOB_CHECK_NOW,
                new ComponentName(ctx, ContentCheckJob.class))
                .setMinimumLatency(0)
                .setOverrideDeadline(60L * 1000L)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build();
        try {
            js.schedule(job);
        } catch (Exception ignored) {
        }
    }

    /** After reboot: alarms are lost, so re-arm from stored expiry. */
    static void restoreAfterBoot(Context ctx) {
        long expiry = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getLong(KEY_CREDIT_EXPIRY, 0);
        if (expiry > System.currentTimeMillis()) {
            scheduleCreditExpiry(ctx, expiry);
        }
        scheduleContentCheck(ctx);
        runCheckNow(ctx);
    }
}
