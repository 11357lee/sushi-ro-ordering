"use client";

import { useEffect, useState } from "react";
import type { RestaurantSettings, WaitingTime } from "@/types";
import {
  RESTAURANT_PHONE,
  RESTAURANT_PHONE_LINK,
  VACATION_NOTICE_MESSAGE,
} from "@/lib/constants";
import { WAITING_TIME_COLORS, WAITING_TIME_LABELS } from "@/types";
import {
  getWaitingTimeText,
  getActiveSpecialClosure,
  isOrderingDisabled,
  isPauseActive,
  isRestaurantOpen,
  isVacationClosure,
} from "@/lib/utils";

interface RestaurantBannerProps {
  initialSettings: RestaurantSettings;
  initialWaitingTime: WaitingTime;
}

export function RestaurantBanner({
  initialSettings,
  initialWaitingTime,
}: RestaurantBannerProps) {
  const [settings, setSettings] = useState(initialSettings);
  const [waitingTime, setWaitingTime] = useState(initialWaitingTime);
  const [demoMode, setDemoMode] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = async () => {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      if (data.waitingTime) setWaitingTime(data.waitingTime);
      setDemoMode(Boolean(data.demoMode));
      setNow(new Date());
    };
    refresh();
    const interval = setInterval(refresh, 15000);
    const clock = setInterval(() => setNow(new Date()), 15000);
    return () => {
      clearInterval(interval);
      clearInterval(clock);
    };
  }, []);

  const phone = settings.phone || RESTAURANT_PHONE;
  const specialClosure = getActiveSpecialClosure(settings, now);
  const testMode = Boolean(settings.test_mode);
  const open =
    isRestaurantOpen(settings, now) && !isOrderingDisabled(now, settings);
  const paused = isPauseActive(settings.pause_until) && !testMode;
  const waitColor = WAITING_TIME_COLORS[waitingTime.minutes] ?? "bg-emerald-500";
  const closureMessage =
    specialClosure?.message?.trim() ||
    (specialClosure
      ? `Closed for vacation (${specialClosure.start === specialClosure.end ? specialClosure.start : `${specialClosure.start} – ${specialClosure.end}`}). Online ordering will resume when we reopen.`
      : null);

  return (
    <section className="relative overflow-hidden bg-stone-900 text-white">
      <div
        className="absolute inset-0 bg-cover bg-center opacity-30"
        style={{
          backgroundImage: settings.banner_image_url
            ? `url(${settings.banner_image_url})`
            : "linear-gradient(135deg, #1a1a1a 0%, #374151 100%)",
        }}
      />
      <div className="relative mx-auto grid max-w-6xl gap-4 px-4 py-8 sm:py-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start lg:gap-8">
        <div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Sushi-Ro</h1>
            <a
              href={`tel:${RESTAURANT_PHONE_LINK}`}
              className="text-sm text-stone-200 hover:text-white sm:text-base"
            >
              {phone}
            </a>
          </div>
          <p className="mt-2 text-sm text-stone-300 sm:text-base">
            Pickup only · Pay in store
          </p>
          <p className="mt-1 text-xs text-stone-400 sm:text-sm">
            Mon–Sat 11:30am–9pm · Sun 12pm–9pm
          </p>
        </div>
        <div className="lg:pt-1">
        {demoMode && (
          <div className="rounded-xl bg-sky-500/20 p-3 text-sm text-sky-50 ring-1 ring-sky-300/40">
            <p className="font-semibold">Demo menu (not live Supabase)</p>
            <p className="mt-1 text-sky-100/90">
              Local env still has placeholder Supabase keys, so edits in the Supabase dashboard
              will not show here. Put your real project URL and keys in{" "}
              <code className="rounded bg-black/30 px-1">.env.local</code> and restart the app.
            </p>
          </div>
        )}
        {isVacationClosure(now) && (
          <div className={`rounded-xl bg-red-500/20 p-3 text-sm font-semibold text-red-50 ring-1 ring-red-300/40 ${demoMode ? "mt-3" : ""}`}>
            {VACATION_NOTICE_MESSAGE}
          </div>
        )}
        <div className={`rounded-xl bg-amber-500/15 p-3 text-sm text-amber-50 ring-1 ring-amber-300/30 ${demoMode || isVacationClosure(now) ? "mt-3" : ""}`}>
          Please place your order early when possible. For orders over $300 or catering
          requests, call us at least one day in advance. For cancellations, please call{" "}
          <a href={`tel:${RESTAURANT_PHONE_LINK}`} className="font-semibold underline">
            {phone}
          </a>
          .
        </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 lg:col-span-2">
          {testMode && (
            <span className="inline-flex items-center rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-stone-950 ring-1 ring-amber-200 sm:text-sm">
              Test mode — you can place an order now
            </span>
          )}
          {specialClosure && !testMode ? (
            <span className="inline-flex max-w-full items-center rounded-full bg-red-500/20 px-3 py-1 text-xs font-semibold text-red-200 ring-1 ring-red-400/40 sm:text-sm">
              {closureMessage}
            </span>
          ) : (
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold sm:text-sm ${
                open && !paused
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40"
                  : "bg-red-500/20 text-red-300 ring-1 ring-red-400/40"
              }`}
            >
              {paused ? "Paused" : open ? "Open" : "Closed"}
            </span>
          )}
          {open && !paused && (!specialClosure || testMode) && (
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold text-white sm:text-sm ${waitColor}`}
            >
              {getWaitingTimeText(waitingTime.minutes)} ·{" "}
              {WAITING_TIME_LABELS[waitingTime.minutes]}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
