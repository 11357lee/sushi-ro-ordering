"use client";

import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  VACATION_CLOSURE_MESSAGE,
  VACATION_TESTING_MESSAGE,
} from "@/lib/constants";
import { isVacationClosure } from "@/lib/utils";

const DISMISS_KEY = "sushi-ro-vacation-notice-dismissed-v2";

function subscribe() {
  return () => {};
}

function shouldShowVacationPopup(pathname: string | null): boolean {
  if (pathname?.startsWith("/admin")) return false;
  if (!isVacationClosure()) return false;
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) !== "1";
  } catch {
    return true;
  }
}

export function VacationPopup() {
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(false);
  const shouldShow = useSyncExternalStore(
    subscribe,
    () => shouldShowVacationPopup(pathname),
    () => false
  );
  const open = shouldShow && !dismissed;

  if (!open) return null;

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage failures; closing the dialog is enough for this visit.
    }
    setDismissed(true);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vacation-notice-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <h2 id="vacation-notice-title" className="text-lg font-bold text-stone-900">
          Vacation notice
        </h2>
        <p className="mt-3 text-base leading-relaxed text-stone-700">{VACATION_CLOSURE_MESSAGE}</p>
        <p className="mt-3 text-base leading-relaxed text-stone-700">{VACATION_TESTING_MESSAGE}</p>
        <button
          type="button"
          onClick={dismiss}
          className="mt-5 w-full rounded-lg bg-stone-900 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
        >
          OK
        </button>
      </div>
    </div>
  );
}
