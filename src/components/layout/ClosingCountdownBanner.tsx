"use client";

import { useEffect, useState } from "react";
import { getWebpageClosingBanner } from "@/lib/utils";

export function ClosingCountdownBanner() {
  const [banner, setBanner] = useState(() => getWebpageClosingBanner());

  useEffect(() => {
    let testMode = false;

    const updateBanner = () => {
      setBanner(getWebpageClosingBanner(new Date(), { test_mode: testMode }));
    };

    const refresh = async () => {
      try {
        const res = await fetch("/api/settings");
        const data = await res.json();
        testMode = Boolean(data.settings?.test_mode);
      } catch {
        // Keep showing the countdown from the last known settings.
      }
      updateBanner();
    };

    void refresh();
    const interval = setInterval(() => {
      void refresh();
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  if (!banner.show) return null;

  const label = banner.closed
    ? "Pickup web page is closed"
    : `Pickup web page closing in ${banner.minutesLeft} minute${banner.minutesLeft === 1 ? "" : "s"}`;

  return (
    <div className="border-t border-amber-200 bg-amber-50 px-3 py-1 text-center text-xs font-semibold text-amber-950 sm:text-sm">
      {label}
    </div>
  );
}
