package com.nexlink.cinemora;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Fires at the exact moment the 24-hour credit pass expires. */
public class CreditAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        context.getSharedPreferences(Notify.PREFS, Context.MODE_PRIVATE)
                .edit().remove(Notify.KEY_CREDIT_EXPIRY).apply();
        Notify.post(context, Notify.CHANNEL_CREDIT, Notify.ID_CREDIT,
                "Your CINEMORA credit expired",
                "Watch a short ad to renew your 24-hour pass and keep watching.",
                Notify.OPEN_EARN_CREDIT);
    }
}
