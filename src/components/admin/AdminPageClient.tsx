"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addMinutes } from "date-fns";
import type { MenuData, MenuItem, Order, SpecialClosedPeriod } from "@/types";
import { WAITING_TIME_LABELS } from "@/types";
import {
  formatPhoneDisplay,
  formatOrderDate,
  formatPickupTime,
  formatPrice,
  formatSpecialClosureLabel,
  isPauseActive,
  isOrderingDisabled,
  isRestaurantOpen,
  isWithinBusinessHours,
  normalizeSpecialClosedPeriods,
  restaurantCalendarDate,
  formatAdminOrderItemParts,
  sortOrderItemsForAdmin,
  toDisplayName,
} from "@/lib/utils";
import { acceptSecondsRemaining, formatAcceptCountdown } from "@/lib/order-accept-window";
import { adminSound, ADMIN_SOUND_POST_CLEAR_MUTE_MS } from "@/lib/admin-sound";

type AdminTab = "orders" | "settings" | "soldout";

const CUSTOMER_CANCELLED_REASON = "Customer cancelled online";
const PREP_MINUTE_OPTIONS_PRIMARY = ["5", "10", "15", "20", "25", "30", "35", "40", "45", "50"];
const PREP_MINUTE_OPTIONS_EXTENDED = ["60", "70", "80", "90", "100", "120"];
const CANCEL_ALERT_STORAGE_KEY = "sushi-ro-admin-cancel-alerts";
const REMEMBER_DEVICE_KEY = "sushi-ro-admin-remembered-key";
/** Auto-close item popup on new order only after this long with no screen touches. */
const ADMIN_IDLE_POPUP_CLOSE_MS = 15 * 60 * 1000;

type AdminAuthFailure = "empty" | "invalid" | "network";
type AdminAuthResult = { ok: true } | { ok: false; reason: AdminAuthFailure };

function normalizeAdminKey(value: string): string {
  return value
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
}

function adminAuthErrorMessage(reason: AdminAuthFailure, savedDevice = false): string {
  if (reason === "network") {
    return "Cannot reach the server. Check your Wi-Fi connection and try again.";
  }
  if (reason === "empty") {
    return "Enter your admin API key.";
  }
  return savedDevice
    ? "Saved iPad login no longer works. Enter your admin key again."
    : "Incorrect admin key.";
}

function loadCancelAlertedIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.sessionStorage.getItem(CANCEL_ALERT_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function persistCancelAlertedIds(ids: Set<string>) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(CANCEL_ALERT_STORAGE_KEY, JSON.stringify([...ids]));
}

function customerTitle(order: Order): string {
  const first = order.customer?.first_name ? toDisplayName(order.customer.first_name) : "Guest";
  const last = order.customer?.last_name ? toDisplayName(order.customer.last_name) : "";
  return `${first}${last ? ` ${last}` : ""}`.trim();
}

function formatCountdown(pickupTime: string | null, now: Date): string | null {
  if (!pickupTime) return null;
  const diffMs = new Date(pickupTime).getTime() - now.getTime();
  if (diffMs <= 0) return null;
  const totalMinutes = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function acceptPickupDetails(
  order: Order,
  pickupInputs: Record<string, string>,
  waitingMinutes: number
): { pickupTime: string; prepMinutes: number } {
  if (order.pickup_type === "scheduled" && order.pickup_time) {
    return { pickupTime: order.pickup_time, prepMinutes: 0 };
  }
  const prepMinutes = Math.max(
    1,
    Number(pickupInputs[order.id] ?? waitingMinutes) || waitingMinutes
  );
  return { pickupTime: pickupIsoFromPrepMinutes(String(prepMinutes)), prepMinutes };
}

function pickupIsoFromPrepMinutes(minutes: string): string {
  const prepMinutes = Math.max(1, Number(minutes) || 15);
  return addMinutes(new Date(), prepMinutes).toISOString();
}

function PopupPendingActions({
  order,
  pickupInputs,
  setPickupInputs,
  reasonInputs,
  setReasonInputs,
  customReasonInputs,
  setCustomReasonInputs,
  waitingMinutes,
  now,
  onUpdateOrder,
}: {
  order: Order;
  pickupInputs: Record<string, string>;
  setPickupInputs: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  reasonInputs: Record<string, string>;
  setReasonInputs: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  customReasonInputs: Record<string, string>;
  setCustomReasonInputs: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  waitingMinutes: number;
  now: Date;
  onUpdateOrder: (
    orderId: string,
    status: string,
    pickupTime?: string,
    statusReason?: string,
    prepMinutes?: number
  ) => void;
}) {
  const acceptDetails = acceptPickupDetails(order, pickupInputs, waitingMinutes);
  const acceptRemaining = acceptSecondsRemaining(order, now.getTime());

  return (
    <div className="mt-2 space-y-2">
      {order.pickup_type === "asap" && (
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-400">
            Prep (min)
          </p>
          <div className="grid grid-cols-5 gap-1.5">
            {PREP_MINUTE_OPTIONS_PRIMARY.map((minutes) => (
              <button
                key={minutes}
                type="button"
                onClick={() => {
                  setPickupInputs((prev) => ({ ...prev, [order.id]: minutes }));
                }}
                className={`min-h-11 rounded-lg px-0.5 py-2 text-sm font-bold ${
                  pickupInputs[order.id] === minutes
                    ? "bg-stone-900 text-white"
                    : "bg-stone-100 text-stone-800"
                }`}
              >
                {minutes}
              </button>
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-6 gap-1.5">
            {PREP_MINUTE_OPTIONS_EXTENDED.map((minutes) => (
              <button
                key={minutes}
                type="button"
                onClick={() => {
                  setPickupInputs((prev) => ({ ...prev, [order.id]: minutes }));
                }}
                className={`min-h-11 rounded-lg px-0.5 py-2 text-sm font-bold ${
                  pickupInputs[order.id] === minutes
                    ? "bg-stone-900 text-white"
                    : "bg-amber-100 text-amber-950"
                }`}
              >
                {minutes}
              </button>
            ))}
          </div>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={pickupInputs[order.id] ?? ""}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, "").slice(0, 3);
              setPickupInputs((prev) => ({ ...prev, [order.id]: value }));
            }}
            placeholder="Custom min"
            className="mt-2 w-full rounded-lg border border-stone-200 px-3 py-2.5 text-base"
          />
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() =>
            onUpdateOrder(
              order.id,
              "accepted",
              acceptDetails.pickupTime,
              undefined,
              acceptDetails.prepMinutes
            )
          }
          disabled={acceptRemaining !== null && acceptRemaining <= 0}
          className={`min-h-12 rounded-xl px-2 py-2.5 text-base font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 ${
            acceptRemaining !== null && acceptRemaining <= 60
              ? "bg-[#9E8C6B] hover:bg-[#8F7E5F]"
              : "bg-[#73856B] hover:bg-[#66785E]"
          }`}
        >
          <span className="leading-tight">Accept</span>
          {acceptRemaining !== null && (
            <span className="ml-1.5 font-mono text-base font-extrabold tabular-nums text-white/90">
              {formatAcceptCountdown(acceptRemaining)}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateOrder(
              order.id,
              "rejected",
              undefined,
              reasonInputs[order.id] === "Custom message"
                ? customReasonInputs[order.id] || "Custom message"
                : reasonInputs[order.id] ?? "Out of items"
            )
          }
          className="min-h-12 rounded-xl bg-[#806E61] px-2 py-2.5 text-base font-bold text-white hover:bg-[#716155]"
        >
          Reject
        </button>
      </div>
      <select
        value={reasonInputs[order.id] ?? "Out of items"}
        onChange={(e) =>
          setReasonInputs((prev) => ({ ...prev, [order.id]: e.target.value }))
        }
        className="min-h-11 w-full rounded-lg border border-stone-200 px-3 py-2.5 text-base font-medium text-stone-700"
      >
        <option>Out of items</option>
        <option>Restaurant too busy</option>
        <option>Custom message</option>
      </select>
      {reasonInputs[order.id] === "Custom message" && (
        <input
          type="text"
          placeholder="Reject message"
          onChange={(e) =>
            setCustomReasonInputs((prev) => ({
              ...prev,
              [order.id]: e.target.value,
            }))
          }
          className="min-h-11 w-full rounded-lg border border-stone-200 px-3 py-2.5 text-base"
        />
      )}
    </div>
  );
}

function OrderExtras({ order, compact = false }: { order: Order; compact?: boolean }) {
  const extras: string[] = [];
  extras.push(order.cutlery ? `Cutlery x${order.cutlery_quantity}` : "No cutlery");
  if (order.extra_wasabi) extras.push("Extra wasabi");
  if (order.extra_ginger) extras.push("Extra ginger");
  if (order.extra_soy_sauce) extras.push("Extra soy sauce");
  if (order.no_wasabi) extras.push("No wasabi");
  if (order.no_ginger) extras.push("No ginger");
  if (order.no_soy_sauce) extras.push("No soy sauce");

  if (!extras.length) return null;

  return (
    <ul className={`flex flex-nowrap ${compact ? "gap-1 text-xs" : "gap-1.5 text-sm"}`}>
      {extras.map((line) => (
        <li
          key={line}
          className={`whitespace-nowrap rounded-lg bg-stone-100 font-medium text-stone-700 ${
            compact ? "px-2 py-0.5" : "px-2.5 py-1.5"
          }`}
        >
          {line}
        </li>
      ))}
    </ul>
  );
}

function SpecialNotes({ order }: { order: Order }) {
  const notes = [order.allergy_notes, order.special_instructions].filter(Boolean);
  if (!notes.length) return null;

  return (
    <div className="my-1 rounded-md bg-red-50 px-2 py-1.5 text-base font-semibold text-red-700">
      {notes.join(" · ")}
    </div>
  );
}

function OrderItems({
  order,
  menuItemsById,
}: {
  order: Order;
  menuItemsById: Map<string, { categorySlug: string; categorySort?: number }>;
}) {
  const items = sortOrderItemsForAdmin(order.order_items ?? [], menuItemsById);
  const rows = items.map((item, index) => {
    const isGF = item.section_slug === "gluten-free";
    const prev = index > 0 ? items[index - 1] : null;
    const prevIsGF = prev?.section_slug === "gluten-free";
    const { title, optionSummary } = formatAdminOrderItemParts(item);
    return {
      item,
      isGF,
      title,
      optionSummary,
      showDivider: prev !== null && prevIsGF !== isGF,
    };
  });

  return (
    <ul className="space-y-1.5 rounded-lg bg-stone-50 px-2.5 py-2.5 text-xl leading-snug">
      {rows.map(({ item, isGF, title, optionSummary, showDivider }) => (
        <li key={item.id}>
          {showDivider && <div className="my-1.5 border-t border-stone-200" />}
          <div className={isGF ? "rounded-md bg-purple-50 px-1.5 py-1 text-purple-950" : "px-1.5 py-0.5"}>
            <p className="text-xl font-medium text-stone-800">
              {item.quantity}x {title}
              {optionSummary ? (
                <span className="font-normal text-sky-700"> - {optionSummary}</span>
              ) : null}
              {isGF && <span className="ml-1.5 text-lg font-normal text-purple-700">GF</span>}
            </p>
            {item.special_request && (
              <p className="text-lg font-normal italic text-red-600">{item.special_request}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function AdminPageClient() {
  const [apiKey, setApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<AdminTab>("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuData | null>(null);
  const [waitingMinutes, setWaitingMinutes] = useState(15);
  const [soldOutIds, setSoldOutIds] = useState<string[]>([]);
  const [pauseUntil, setPauseUntil] = useState<string | null>(null);
  const [testMode, setTestMode] = useState(false);
  const [specialClosedPeriods, setSpecialClosedPeriods] = useState<SpecialClosedPeriod[]>([]);
  const [closedStartDate, setClosedStartDate] = useState("");
  const [closedEndDate, setClosedEndDate] = useState("");
  const [closedMessage, setClosedMessage] = useState("");
  const [closingTime, setClosingTime] = useState("21:00:00");
  const [pickupInputs, setPickupInputs] = useState<Record<string, string>>({});
  const [reasonInputs, setReasonInputs] = useState<Record<string, string>>({});
  const [customReasonInputs, setCustomReasonInputs] = useState<Record<string, string>>({});
  const cancellationAlertedIdsRef = useRef<Set<string>>(new Set());
  const cancellationAlertsReadyRef = useRef(false);
  const ordersReadyRef = useRef(false);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const knownOrdersSeededRef = useRef(false);
  const lastInteractionAtRef = useRef<number>(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundUnlocked, setSoundUnlocked] = useState(false);
  const [expandedSoldOutCategory, setExpandedSoldOutCategory] = useState<string | null>(null);
  const [now, setNow] = useState(new Date());
  const [loading, setLoading] = useState(false);
  const [testModeSaving, setTestModeSaving] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [orderMenuOpenId, setOrderMenuOpenId] = useState<string | null>(null);
  const [itemsPopupOrderId, setItemsPopupOrderId] = useState<string | null>(null);

  const headers = useCallback(
    () => ({
      "Content-Type": "application/json",
      "x-admin-key": apiKey,
    }),
    [apiKey]
  );

  const authenticateWithKey = useCallback(async (key: string): Promise<AdminAuthResult> => {
    const trimmed = normalizeAdminKey(key);
    if (!trimmed) return { ok: false, reason: "empty" };
    try {
      const res = await fetch("/api/admin", { headers: { "x-admin-key": trimmed } });
      if (res.status === 401) return { ok: false, reason: "invalid" };
      if (!res.ok) return { ok: false, reason: "network" };
      const data = await res.json();
      setApiKey(trimmed);
      setOrders(
        (data.orders ?? []).sort(
          (a: Order, b: Order) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      );
      ordersReadyRef.current = true;
      setAuthenticated(true);
      setLoginError("");
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    if (!apiKey) return;
    try {
      const res = await fetch("/api/admin", { headers: { "x-admin-key": apiKey } });
      if (res.ok) {
        const data = await res.json();
        setOrders(
          (data.orders ?? []).sort(
            (a: Order, b: Order) =>
              new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )
        );
        ordersReadyRef.current = true;
        setAuthenticated(true);
      }
    } catch {
      // Network blips during HMR/polling — keep last known orders.
    }
  }, [apiKey]);

  useEffect(() => {
    document.documentElement.setAttribute("data-admin-hydrated", "1");
    const warning = document.getElementById("admin-compat-warning");
    if (warning) {
      warning.style.display = "none";
      warning.classList.add("hidden");
    }
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem(REMEMBER_DEVICE_KEY)?.trim();
    if (!saved) return;

    queueMicrotask(() => {
      setRememberDevice(true);
      setApiKey(saved);
      setLoading(true);
    });

    const timer = window.setTimeout(() => {
      void authenticateWithKey(saved)
        .then((result) => {
          if (result.ok) return;
          if (result.reason === "invalid") {
            window.localStorage.removeItem(REMEMBER_DEVICE_KEY);
            setRememberDevice(false);
            setApiKey("");
          }
          setLoginError(adminAuthErrorMessage(result.reason, result.reason === "invalid"));
        })
        .finally(() => setLoading(false));
    }, 0);

    return () => window.clearTimeout(timer);
  }, [authenticateWithKey]);
  const fetchSettings = useCallback(async () => {
    const res = await fetch("/api/settings");
    const data = await res.json();
    setWaitingMinutes(data.waitingTime?.minutes ?? 15);
    setSoldOutIds(data.settings?.sold_out_item_ids ?? []);
    setPauseUntil(data.settings?.pause_until ?? null);
    setTestMode(Boolean(data.settings?.test_mode));
    const today = restaurantCalendarDate();
    const periods = normalizeSpecialClosedPeriods(data.settings?.special_closed_dates).filter(
      (period) => period.end >= today
    );
    setSpecialClosedPeriods(periods);
    // Persist purge of past dates when any remain in storage
    const rawCount = normalizeSpecialClosedPeriods(data.settings?.special_closed_dates).length;
    if (rawCount > periods.length) {
      void fetch("/api/admin", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": apiKey,
        },
        body: JSON.stringify({
          action: "update_special_closed_dates",
          specialClosedDates: periods,
        }),
      });
    }
    setClosingTime(data.settings?.closing_time ?? "21:00:00");
  }, [apiKey]);

  const fetchMenu = useCallback(async () => {
    const res = await fetch("/api/menu");
    if (res.ok) {
      setMenu(await res.json());
    }
  }, []);

  useEffect(() => {
    if (!authenticated) return;

    const loadAdminData = async () => {
      await Promise.all([fetchOrders(), fetchSettings(), fetchMenu()]);
    };

    void loadAdminData();

    const interval = setInterval(fetchOrders, 5000);
    return () => clearInterval(interval);
  }, [authenticated, fetchOrders, fetchSettings, fetchMenu]);

  const hasPendingAsap = orders.some(
    (order) => order.status === "pending" && order.pickup_type === "asap"
  );

  useEffect(() => {
    // Tick every second while an ASAP accept timer is on screen; otherwise every 30s.
    const interval = setInterval(() => setNow(new Date()), hasPendingAsap ? 1000 : 30000);
    return () => clearInterval(interval);
  }, [hasPendingAsap]);

  const playTestSound = useCallback((kind: "asap" | "scheduled" | "customer-cancelled") => {
    setSoundEnabled(true);
    setSoundUnlocked(true);
    adminSound.playTest(kind);
  }, []);

  const unlockAudio = useCallback(async () => {
    const ok = await adminSound.unlock();
    setSoundUnlocked(ok || adminSound.isUnlocked());
    if (ok) setSoundEnabled(true);
  }, []);

  const enableSound = () => {
    setSoundEnabled(true);
    void unlockAudio().then(() => {
      playTestSound("asap");
    });
  };

  useEffect(() => {
    if (!authenticated || soundUnlocked) return;

    const unlockOnGesture = () => {
      void unlockAudio();
    };

    window.addEventListener("pointerdown", unlockOnGesture, { once: true });
    window.addEventListener("touchstart", unlockOnGesture, { once: true, passive: true });
    window.addEventListener("keydown", unlockOnGesture, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockOnGesture);
      window.removeEventListener("touchstart", unlockOnGesture);
      window.removeEventListener("keydown", unlockOnGesture);
    };
  }, [authenticated, soundUnlocked, unlockAudio]);

  // iPad Safari suspends audio when the tab is backgrounded — resume on focus.
  useEffect(() => {
    if (!authenticated || !soundUnlocked) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        adminSound.resumeIfNeeded();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [authenticated, soundUnlocked]);

  useEffect(() => {
    queueMicrotask(() => {
      setPickupInputs((prev) => {
        const next = { ...prev };
        orders.forEach((order) => {
          if (!next[order.id]) {
            next[order.id] = String(waitingMinutes);
          }
        });
        return next;
      });
    });
  }, [orders, waitingMinutes]);

  const handleLogin = async (e?: React.FormEvent | React.MouseEvent | React.KeyboardEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (loading) return;
    setLoading(true);
    setLoginError("");
    ordersReadyRef.current = false;
    cancellationAlertsReadyRef.current = false;
    // Unlock audio during this tap so order alerts work without a second touch.
    void unlockAudio();
    const normalizedKey = normalizeAdminKey(apiKey);
    setApiKey(normalizedKey);
    const result = await authenticateWithKey(normalizedKey);
    if (!result.ok) {
      setLoginError(adminAuthErrorMessage(result.reason));
      setLoading(false);
      return;
    }
    if (rememberDevice) {
      window.localStorage.setItem(REMEMBER_DEVICE_KEY, normalizedKey);
    } else {
      window.localStorage.removeItem(REMEMBER_DEVICE_KEY);
    }
    setLoading(false);
  };

  const handleLogout = () => {
    adminSound.stopAll();
    setAuthenticated(false);
    setOrders([]);
    ordersReadyRef.current = false;
    cancellationAlertsReadyRef.current = false;
    knownOrdersSeededRef.current = false;
    knownOrderIdsRef.current = new Set();
    setApiKey("");
    setSoundUnlocked(false);
    setRememberDevice(false);
    setItemsPopupOrderId(null);
    window.localStorage.removeItem(REMEMBER_DEVICE_KEY);
  };

  const updateOrder = async (
    orderId: string,
    status: string,
    pickupTime?: string,
    statusReason?: string,
    prepMinutes?: number
  ) => {
    // Optimistically clear pending and hard-stop sound before the network round-trip.
    if (status !== "pending") {
      let remainingPending = 0;
      setOrders((prev) => {
        const next = prev.map((order) =>
          order.id === orderId
            ? {
                ...order,
                status: status as Order["status"],
                status_reason: statusReason ?? order.status_reason,
                pickup_time: pickupTime ?? order.pickup_time,
              }
            : order
        );
        remainingPending = next.filter((o) => o.status === "pending").length;
        return next;
      });
      if (remainingPending === 0) {
        adminSound.setKind(null);
        adminSound.stopPending({ muteMs: ADMIN_SOUND_POST_CLEAR_MUTE_MS });
      }
    }
    await fetch("/api/admin", {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({
        action: "update_order",
        orderId,
        status,
        pickupTime,
        prepMinutes,
        statusReason,
      }),
    });
    if (status !== "pending") {
      setItemsPopupOrderId((current) => (current === orderId ? null : current));
    }
    fetchOrders();
  };

  const updateWaitingTime = async (minutes: number) => {
    if (!restaurantOpen) return;
    await fetch("/api/admin", {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({ action: "update_waiting_time", waitingMinutes: minutes }),
    });
    setWaitingMinutes(minutes);
  };

  const dismissOrders = async () => {
    if (!confirm("Clear all orders from the screen? They remain in the database.")) return;
    await fetch("/api/admin", {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({ action: "dismiss_orders" }),
    });
    fetchOrders();
  };

  const pauseService = async (pauseDuration: string) => {
    await fetch("/api/admin", {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({ action: "pause_service", pauseDuration, closingTime }),
    });
    fetchSettings();
    setSettingsMessage("Pause updated.");
  };

  const updateTestMode = async (enabled: boolean) => {
    if (testModeSaving) return;
    setTestModeSaving(true);
    setSettingsMessage(enabled ? "Turning on test mode…" : "Turning off test mode…");
    const previous = testMode;
    setTestMode(enabled);
    try {
      const res = await fetch("/api/admin", {
        method: "PATCH",
        headers: headers(),
        body: JSON.stringify({ action: "update_test_mode", testMode: enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTestMode(previous);
        setSettingsMessage(
          typeof data.error === "string"
            ? data.error
            : "Could not update test mode. Check your admin key and try again."
        );
        return;
      }
      setTestMode(Boolean(data.testMode ?? enabled));
      // Refresh other settings, but keep the value we just saved if the row omits it.
      try {
        const settingsRes = await fetch("/api/settings");
        const settingsData = await settingsRes.json();
        setWaitingMinutes(settingsData.waitingTime?.minutes ?? 15);
        setSoldOutIds(settingsData.settings?.sold_out_item_ids ?? []);
        setPauseUntil(settingsData.settings?.pause_until ?? null);
        if (typeof settingsData.settings?.test_mode === "boolean") {
          setTestMode(settingsData.settings.test_mode);
        }
      } catch {
        // Keep optimistic testMode value.
      }
      setSettingsMessage(
        enabled ? "Test mode is on. You can place a test order now." : "Test mode is off."
      );
    } catch {
      setTestMode(previous);
      setSettingsMessage("Could not update test mode. Check your connection and try again.");
    } finally {
      setTestModeSaving(false);
    }
  };

  const toggleSoldOut = async (itemId: string) => {
    const next = soldOutIds.includes(itemId)
      ? soldOutIds.filter((id) => id !== itemId)
      : [...soldOutIds, itemId];

    await fetch("/api/admin", {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({ action: "update_sold_out", soldOutItemIds: next }),
    });
    setSoldOutIds(next);
  };

  const updateSpecialClosedPeriods = async (periods: SpecialClosedPeriod[]) => {
    await fetch("/api/admin", {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({ action: "update_special_closed_dates", specialClosedDates: periods }),
    });
    setSpecialClosedPeriods(periods);
  };

  const menuItemsByCategory = useMemo(() => {
    if (!menu) return [];
    return menu.categories.map((category) => {
      const section = menu.sections.find((s) => s.id === category.section_id);
      return {
        category,
        section,
        items: menu.items.filter((item) => item.category_id === category.id),
      };
    });
  }, [menu]);

  const menuItemsById = useMemo(() => {
    const map = new Map<string, { categorySlug: string; categorySort?: number }>();
    if (!menu) return map;
    for (const item of menu.items) {
      const category = menu.categories.find((c) => c.id === item.category_id);
      map.set(item.id, {
        categorySlug: category?.slug ?? "other",
        categorySort: category?.sort_order,
      });
    }
    return map;
  }, [menu]);

  const itemsPopupOrder = useMemo(
    () => orders.find((order) => order.id === itemsPopupOrderId) ?? null,
    [orders, itemsPopupOrderId]
  );

  const restaurantOpen = isRestaurantOpen({
    pause_until: pauseUntil,
    closing_time: closingTime,
    timezone: "America/Toronto",
    special_closed_dates: specialClosedPeriods,
    test_mode: testMode,
  });
  const paused = isPauseActive(pauseUntil);
  const withinBusinessHours = isWithinBusinessHours();

  useEffect(() => {
    if (!authenticated) {
      cancellationAlertsReadyRef.current = false;
      ordersReadyRef.current = false;
      adminSound.stopAll();
      return;
    }

    if (!ordersReadyRef.current) return;

    const customerCancelledOrders = orders.filter(
      (order) =>
        order.status === "cancelled" &&
        order.status_reason === CUSTOMER_CANCELLED_REASON
    );
    const customerCancelledIds = customerCancelledOrders.map((order) => order.id);

    if (!cancellationAlertsReadyRef.current) {
      loadCancelAlertedIds().forEach((id) => cancellationAlertedIdsRef.current.add(id));
      customerCancelledIds.forEach((id) => cancellationAlertedIdsRef.current.add(id));
      persistCancelAlertedIds(cancellationAlertedIdsRef.current);
      cancellationAlertsReadyRef.current = true;
      return;
    }

    const newCustomerCancelledIds = customerCancelledIds.filter(
      (id) => !cancellationAlertedIdsRef.current.has(id)
    );
    if (newCustomerCancelledIds.length === 0) return;

    newCustomerCancelledIds.forEach((id) => cancellationAlertedIdsRef.current.add(id));
    persistCancelAlertedIds(cancellationAlertedIdsRef.current);
    if (soundEnabled && soundUnlocked) {
      adminSound.playCancelTwice();
    }
  }, [authenticated, orders, soundEnabled, soundUnlocked]);

  const hasPendingAlert =
    authenticated &&
    soundEnabled &&
    soundUnlocked &&
    tab === "orders" &&
    restaurantOpen &&
    orders.some((order) => order.status === "pending");

  const pendingKind: "asap" | "scheduled" | null = hasPendingAlert
    ? orders.some((order) => order.status === "pending" && order.pickup_type === "asap")
      ? "asap"
      : "scheduled"
    : null;

  // Drive the singleton sound controller. startPending is idempotent — order polls won't restart it.
  useEffect(() => {
    if (!hasPendingAlert || !pendingKind) {
      adminSound.setKind(null);
      adminSound.stopPending();
      return;
    }
    adminSound.setKind(pendingKind);
    adminSound.startPending();
  }, [hasPendingAlert, pendingKind]);

  // Track staff touches so we only auto-close popups after long idle.
  useEffect(() => {
    if (!authenticated) return;
    const mark = () => {
      lastInteractionAtRef.current = Date.now();
    };
    lastInteractionAtRef.current = Date.now();
    window.addEventListener("pointerdown", mark, { passive: true });
    window.addEventListener("touchstart", mark, { passive: true });
    window.addEventListener("keydown", mark);
    return () => {
      window.removeEventListener("pointerdown", mark);
      window.removeEventListener("touchstart", mark);
      window.removeEventListener("keydown", mark);
    };
  }, [authenticated]);

  // New orders: always re-alert sound on Orders tab; only auto-close an open
  // item popup (and return to the main list) after 15 minutes with no touches.
  // Never interrupt the Settings page.
  useEffect(() => {
    if (!authenticated || !ordersReadyRef.current) {
      knownOrdersSeededRef.current = false;
      knownOrderIdsRef.current = new Set();
      return;
    }

    const ids = orders.map((order) => order.id);
    if (!knownOrdersSeededRef.current) {
      knownOrderIdsRef.current = new Set(ids);
      knownOrdersSeededRef.current = true;
      return;
    }

    const newOrders = orders.filter((order) => !knownOrderIdsRef.current.has(order.id));
    if (newOrders.length === 0) return;

    newOrders.forEach((order) => knownOrderIdsRef.current.add(order.id));

    const newPending = newOrders.filter((order) => order.status === "pending");
    if (newPending.length === 0) return;

    // Settings / sold-out pages stay undisturbed (no popup close, no forced navigation).
    if (tab === "settings" || tab === "soldout") return;

    if (soundEnabled && soundUnlocked && restaurantOpen) {
      const kind = newPending.some((order) => order.pickup_type === "asap")
        ? "asap"
        : "scheduled";
      adminSound.alertNewPending(kind);
    }

    const idleMs = Date.now() - lastInteractionAtRef.current;
    const popupOpen = itemsPopupOrderId !== null;
    if (popupOpen && idleMs >= ADMIN_IDLE_POPUP_CLOSE_MS) {
      setItemsPopupOrderId(null);
      setOrderMenuOpenId(null);
      setTab("orders");
    }
  }, [
    authenticated,
    orders,
    tab,
    soundEnabled,
    soundUnlocked,
    restaurantOpen,
    itemsPopupOrderId,
  ]);

  // Stop sound when leaving the page / unmounting.
  useEffect(() => {
    return () => {
      adminSound.stopAll();
    };
  }, []);

  if (!authenticated) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5 py-10 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight text-stone-900">Sushi-Ro Admin</h1>
        <p className="mt-2 text-base text-stone-600">
          Kitchen order board for this iPad. Add to Home Screen for a full-screen app.
        </p>
        <form
          method="post"
          action="#"
          onSubmit={handleLogin}
          className="mt-8 space-y-5"
        >
          <div className="space-y-2">
            <input
              type={showApiKey ? "text" : "password"}
              name="admin-api-key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleLogin(e);
                }
              }}
              placeholder="Admin API key"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="go"
              className="min-h-12 w-full rounded-xl border border-stone-200 px-4 py-3 text-base"
            />
            <button
              type="button"
              onClick={() => setShowApiKey((current) => !current)}
              className="min-h-11 px-1 text-base font-medium text-teal-700"
            >
              {showApiKey ? "Hide key" : "Show key"}
            </button>
          </div>
          <label className="flex items-start gap-3 text-base text-stone-600">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="mt-1 h-5 w-5 rounded border-stone-300 text-teal-600 focus:ring-teal-500"
            />
            <span>
              Remember this iPad — stay signed in after refresh on this device only. Use Logout to
              forget it.
            </span>
          </label>
          {loginError && <p className="text-base text-red-600">{loginError}</p>}
          <button
            type="button"
            disabled={loading}
            onClick={handleLogin}
            className="min-h-12 w-full rounded-xl bg-stone-900 py-3.5 text-base font-semibold text-white"
          >
            {loading ? "..." : "Enter"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-3 pb-4 pt-[max(0.5rem,env(safe-area-inset-top))] text-base sm:px-5 sm:pb-6">
      {authenticated && !soundUnlocked && (
        <button
          type="button"
          onClick={enableSound}
          className="mb-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3.5 text-base font-extrabold text-stone-950 shadow-sm"
        >
          Tap once to enable order sounds (required on iPad)
        </button>
      )}
      {authenticated && soundUnlocked && (
        <p className="mb-2 text-sm text-stone-500">
          Keep this admin open. iPad Safari only plays alerts after you unlock sound, and may pause
          if the tab is in the background. Add to Home Screen for a standalone app.
        </p>
      )}
      <div className="sticky top-0 z-20 -mx-3 space-y-3 border-b border-stone-200 bg-stone-100/95 px-3 py-3 backdrop-blur-sm sm:-mx-5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold text-stone-700">Waiting:</span>
          {([15, 30, 60, 120] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={!restaurantOpen}
              onClick={() => updateWaitingTime(m)}
              className={`min-h-11 min-w-[4.25rem] rounded-xl px-3.5 py-2.5 text-base font-bold ${
                waitingMinutes === m
                  ? m <= 15
                    ? "bg-[#73856B] text-white"
                    : m === 30
                      ? "bg-[#9E8C6B] text-white"
                      : "bg-[#806E61] text-white"
                  : "bg-white text-stone-700 ring-1 ring-stone-200 disabled:cursor-not-allowed disabled:opacity-50"
              }`}
            >
              {WAITING_TIME_LABELS[m]}
            </button>
          ))}
          <div className="relative ml-auto">
            <button
              type="button"
              onClick={() => setMoreOpen((open) => !open)}
              className="flex min-h-11 items-center justify-center rounded-xl border border-stone-300 bg-white px-3.5 text-base font-semibold text-stone-700 hover:bg-stone-50"
              aria-label="More admin options"
            >
              More
            </button>
            {moreOpen && (
              <div className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setTab("orders");
                    setMoreOpen(false);
                  }}
                  className="block min-h-11 w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-stone-800 hover:bg-stone-50"
                >
                  Orders
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("soldout");
                    setMoreOpen(false);
                  }}
                  className="block min-h-11 w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-stone-800 hover:bg-stone-50"
                >
                  Sold out items
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("settings");
                    setMoreOpen(false);
                  }}
                  className="block min-h-11 w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-stone-800 hover:bg-stone-50"
                >
                  Settings
                </button>
                {!soundUnlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      enableSound();
                      setMoreOpen(false);
                    }}
                    className="block min-h-11 w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-amber-800 hover:bg-amber-50"
                  >
                    Enable order sounds
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    void dismissOrders();
                  }}
                  className="block min-h-11 w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-stone-800 hover:bg-stone-50"
                >
                  Clear orders
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    handleLogout();
                  }}
                  className="block min-h-11 w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-red-700 hover:bg-red-50"
                >
                  Logout
                </button>
                <p className="border-t border-stone-100 px-3 py-2.5 text-sm text-stone-500">
                  {paused && !testMode
                    ? "Service paused"
                    : testMode
                      ? "Test mode on"
                      : restaurantOpen && !isOrderingDisabled()
                        ? "Open (business hours)"
                        : "Closed (business hours)"}
                </p>
              </div>
            )}
          </div>
        </div>

        {testMode && (
          <p className="rounded-xl bg-amber-100 px-3 py-2.5 text-base font-semibold text-amber-950">
            Test mode is on. Hours are ignored so you can place and accept a test order. Turn it off
            in Settings when you finish.
          </p>
        )}
        {!restaurantOpen && (
          <p className="text-sm text-stone-500">
            Waiting time controls are disabled while the restaurant is closed or paused.
          </p>
        )}
      </div>

      {tab === "orders" && (
        <>
          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
            {orders.length === 0 ? (
              <p className="text-lg text-stone-500 lg:col-span-2">No orders on screen.</p>
            ) : (
              orders.map((order) => {
                const isPending = order.status === "pending";
                const isMissed = order.status === "missed";
                const cancelled = order.status === "cancelled";
                const rejected = order.status === "rejected";
                const customerCancelled =
                  cancelled && order.status_reason === CUSTOMER_CANCELLED_REASON;
                const countdown =
                  order.status === "accepted"
                    ? formatCountdown(order.pickup_time ?? null, now)
                    : null;
                const acceptRemaining = acceptSecondsRemaining(order, now.getTime());

                const orderHeader = (
                  <>
                    {customerCancelled && (
                      <p className="mb-1 rounded-md bg-red-50 px-2 py-1 text-xs font-bold text-red-700">
                        Customer cancelled online
                      </p>
                    )}
                    {isMissed && (
                      <p className="mb-1 rounded-md bg-orange-50 px-2 py-1 text-xs font-bold text-orange-800">
                        Missed — not accepted in 4 minutes
                      </p>
                    )}
                    {isPending && acceptRemaining !== null && (
                      <p
                        className={`mb-1 rounded-md px-2 py-1 text-sm font-extrabold tabular-nums ${
                          acceptRemaining <= 60
                            ? "bg-red-50 text-red-700"
                            : "bg-amber-50 text-amber-900"
                        }`}
                      >
                        Accept in {formatAcceptCountdown(acceptRemaining)}
                      </p>
                    )}
                    {isPending && order.pickup_type === "scheduled" && (
                      <p className="mb-1 rounded-md bg-sky-50 px-2 py-1 text-xs font-bold text-sky-800">
                        Scheduled — accept when ready (no miss timer)
                      </p>
                    )}
                    <p className="text-2xl font-extrabold tracking-tight text-stone-950">
                      {customerTitle(order)}
                    </p>
                    <p className="text-lg font-medium text-stone-600">
                      {formatPickupTime(order.created_at)}
                    </p>
                    <p className="text-lg font-medium text-stone-700">
                      {order.customer?.phone ? formatPhoneDisplay(order.customer.phone) : ""} ·{" "}
                      <span className="capitalize">{order.status}</span>
                    </p>
                    {order.pickup_type === "asap" ? (
                      <p className="text-lg font-bold text-amber-700">ASAP pickup</p>
                    ) : (
                      <p className="text-lg font-bold text-sky-700">
                        Pickup {formatPickupTime(order.pickup_time)}
                        {countdown && (
                          <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-base font-bold text-amber-800">
                            {countdown}
                          </span>
                        )}
                      </p>
                    )}
                    {order.pickup_type === "asap" && order.status === "accepted" && order.pickup_time && (
                      <p className="text-lg font-bold text-stone-800">
                        Ready {formatPickupTime(order.pickup_time)}
                        {countdown && (
                          <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-base font-bold text-amber-800">
                            {countdown}
                          </span>
                        )}
                      </p>
                    )}
                    <div className="mt-2">
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-400">
                        Extras
                      </p>
                      <OrderExtras order={order} compact />
                    </div>
                  </>
                );

                const itemCount = (order.order_items ?? []).reduce(
                  (sum, item) => sum + (item.quantity ?? 1),
                  0
                );

                const totalWithTax =
                  order.total ?? (order.subtotal ?? 0) + (order.tax ?? 0);

                const itemsBlock = (
                  <div className={isPending ? "mt-3" : "mt-2 border-t border-stone-100 pt-2"}>
                    <SpecialNotes order={order} />
                    <div className="flex flex-col items-end gap-2">
                      <div className="text-right">
                        <p className="text-2xl font-extrabold text-stone-950">
                          {formatPrice(totalWithTax)}
                        </p>
                        <p className="text-base font-medium text-stone-500">
                          Tax {formatPrice(order.tax ?? 0)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setItemsPopupOrderId(order.id)}
                        className="min-h-11 rounded-xl border border-stone-300 bg-[#E6E2DB] px-3.5 py-2.5 text-base font-bold text-[#594F47] hover:bg-[#DDD8D0]"
                      >
                        {isPending
                          ? `Review & accept (${itemCount} item${itemCount === 1 ? "" : "s"})`
                          : `View menu (${itemCount} item${itemCount === 1 ? "" : "s"})`}
                      </button>
                    </div>
                  </div>
                );

                return (
                  <div
                    id={`admin-order-${order.id}`}
                    key={order.id}
                    className={`rounded-2xl border-2 bg-white p-3.5 shadow-sm sm:p-4 ${
                      cancelled || rejected || isMissed
                        ? "border-red-500 ring-2 ring-red-100"
                        : isPending
                          ? "border-amber-300"
                          : "border-stone-200"
                    }`}
                  >
                    {isPending ? (
                      <>
                        <div className="text-left">{orderHeader}</div>
                        {itemsBlock}
                      </>
                    ) : (
                      <>
                        <div className="grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                          <div className="text-left">{orderHeader}</div>

                          <div className="space-y-2">
                            {order.status === "accepted" && (
                              <div className="relative flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOrderMenuOpenId((current) =>
                                        current === order.id ? null : order.id
                                      )
                                    }
                                    className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-stone-300 bg-white text-base font-bold text-stone-700 hover:bg-stone-50"
                                    aria-label="Order actions"
                                  >
                                    ⋯
                                  </button>
                                  {orderMenuOpenId === order.id && (
                                    <div className="absolute right-0 z-10 mt-12 w-52 rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg">
                                      <select
                                        value={reasonInputs[order.id] ?? "Customer cancellation"}
                                        onChange={(e) =>
                                          setReasonInputs((prev) => ({
                                            ...prev,
                                            [order.id]: e.target.value,
                                          }))
                                        }
                                        className="mb-1.5 min-h-11 w-full rounded-lg border border-stone-200 px-2.5 py-2 text-base"
                                      >
                                        <option>Customer cancellation</option>
                                        <option>Out of items</option>
                                        <option>Custom message</option>
                                      </select>
                                      {reasonInputs[order.id] === "Custom message" && (
                                        <input
                                          type="text"
                                          placeholder="Cancel message"
                                          onChange={(e) =>
                                            setCustomReasonInputs((prev) => ({
                                              ...prev,
                                              [order.id]: e.target.value,
                                            }))
                                          }
                                          className="mb-1.5 min-h-11 w-full rounded-lg border border-stone-200 px-2.5 py-2 text-base"
                                        />
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOrderMenuOpenId(null);
                                          void updateOrder(
                                            order.id,
                                            "cancelled",
                                            undefined,
                                            reasonInputs[order.id] === "Custom message"
                                              ? customReasonInputs[order.id] || "Custom message"
                                              : reasonInputs[order.id] ?? "Customer cancellation"
                                          );
                                        }}
                                        className="block min-h-11 w-full rounded-lg px-2.5 py-2.5 text-left text-base font-medium text-red-700 hover:bg-red-50"
                                      >
                                        Cancel order
                                      </button>
                                    </div>
                                  )}
                              </div>
                            )}
                          </div>
                        </div>
                        {itemsBlock}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {itemsPopupOrder && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label="Order items"
              onClick={() => setItemsPopupOrderId(null)}
            >
              <div
                className="flex h-[min(92dvh,920px)] max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="shrink-0 border-b border-stone-100 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xl font-semibold text-stone-900">
                        {customerTitle(itemsPopupOrder)}
                        <span className="ml-1.5 font-normal text-stone-500">
                          {formatPickupTime(itemsPopupOrder.created_at)} ·{" "}
                          <span className="capitalize">{itemsPopupOrder.status}</span>
                        </span>
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xl font-semibold tabular-nums text-stone-900">
                        {formatPrice(itemsPopupOrder.total ?? itemsPopupOrder.subtotal)}
                      </p>
                      <p className="text-sm leading-tight text-stone-500">
                        Sub {formatPrice(itemsPopupOrder.subtotal)} · Tax{" "}
                        {formatPrice(itemsPopupOrder.tax ?? 0)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setItemsPopupOrderId(null)}
                      className="min-h-11 shrink-0 rounded-xl border border-stone-200 px-3.5 py-2 text-base font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      Close
                    </button>
                  </div>
                  <div className="mt-2">
                    <OrderExtras order={itemsPopupOrder} compact />
                  </div>
                </div>

                <div className="relative min-h-0 flex-1">
                  <div
                    className="flex h-full flex-col overflow-y-auto overscroll-contain px-4 py-3 pb-16"
                    onClick={() => setItemsPopupOrderId(null)}
                    role="presentation"
                  >
                    {/* Item content stops the close-on-empty-space click */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                      role="presentation"
                    >
                      <SpecialNotes order={itemsPopupOrder} />
                      <OrderItems order={itemsPopupOrder} menuItemsById={menuItemsById} />
                    </div>
                    {/* Remaining empty space inside the popup — tap returns to orders */}
                    <button
                      type="button"
                      className="mt-2 min-h-[12rem] w-full flex-1 cursor-pointer bg-transparent"
                      aria-label="Back to orders"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setItemsPopupOrderId(null)}
                    className="absolute bottom-3 left-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-800 shadow-md hover:bg-stone-50"
                    aria-label="Back to orders"
                    title="Back to orders"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3 10.5 12 3l9 7.5" />
                      <path d="M5 9.5V21h14V9.5" />
                    </svg>
                  </button>
                </div>

                {itemsPopupOrder.status === "pending" && (
                  <div className="shrink-0 border-t border-amber-100 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
                    <PopupPendingActions
                      order={itemsPopupOrder}
                      pickupInputs={pickupInputs}
                      setPickupInputs={setPickupInputs}
                      reasonInputs={reasonInputs}
                      setReasonInputs={setReasonInputs}
                      customReasonInputs={customReasonInputs}
                      setCustomReasonInputs={setCustomReasonInputs}
                      waitingMinutes={waitingMinutes}
                      now={now}
                      onUpdateOrder={updateOrder}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

        </>
      )}

      {tab === "settings" && (
        <div className="mt-6 space-y-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-bold text-stone-900">Settings</h2>
            <button
              type="button"
              onClick={() => setTab("orders")}
              className="min-h-11 rounded-xl border border-stone-300 px-4 py-2.5 text-base font-semibold text-stone-700 hover:bg-stone-50"
            >
              Back to orders
            </button>
          </div>
          <section>
            <h2 className="text-lg font-semibold text-stone-900">Test mode</h2>
            <p className="mt-1 text-sm text-stone-600">
              Turn this on when you want to try the site after hours. Customers can place an order
              and you can accept it in this admin. Turn it off when you are done.
            </p>
            <button
              type="button"
              disabled={testModeSaving}
              onClick={() => void updateTestMode(!testMode)}
              className={`mt-3 min-h-11 rounded-xl px-4 py-2.5 text-base font-semibold disabled:cursor-wait disabled:opacity-70 ${
                testMode
                  ? "bg-amber-400 text-stone-950 hover:bg-amber-300"
                  : "bg-stone-900 text-white hover:bg-stone-800"
              }`}
            >
              {testModeSaving
                ? "Saving…"
                : testMode
                  ? "Turn off test mode"
                  : "Turn on test mode"}
            </button>
            {settingsMessage && (
              <p
                className={`mt-2 text-sm font-medium ${
                  settingsMessage.toLowerCase().includes("could not") ||
                  settingsMessage.toLowerCase().includes("missing") ||
                  settingsMessage.toLowerCase().includes("no restaurant")
                    ? "text-red-700"
                    : "text-emerald-700"
                }`}
              >
                {settingsMessage}
              </p>
            )}
            {testMode && !settingsMessage && (
              <p className="mt-2 text-sm font-medium text-amber-800">
                Test mode is on. The public menu will say you can place an order.
              </p>
            )}
          </section>

          <section>
            <h2 className="text-lg font-semibold text-stone-900">Pause service</h2>
            <p className="mt-1 text-sm text-stone-600">
              Temporarily stop new orders. Store stays open by business hours unless paused.
            </p>
            {paused && pauseUntil && (
              <p className="mt-2 text-sm text-amber-700">
                Paused until {formatOrderDate(pauseUntil)}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                ["rest_of_day", "Rest of day"],
                ["30", "30 mins"],
                ["60", "1 hour"],
                ["120", "2 hours"],
                ["clear", "Resume service"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  disabled={!withinBusinessHours && !testMode && value !== "clear"}
                  onClick={() => pauseService(value)}
                  className="min-h-11 rounded-xl bg-stone-100 px-3.5 py-2.5 text-base font-medium text-stone-700 hover:bg-stone-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>
            {!withinBusinessHours && !testMode && (
              <p className="mt-2 text-sm text-stone-500">
                Pause buttons are available during business hours only.
              </p>
            )}
          </section>

          <section>
            <h2 className="text-lg font-semibold text-stone-900">Special closed dates</h2>
            <p className="mt-1 text-sm text-stone-600">
              Add a start and end date (same day = one day closed). Past periods are removed
              automatically.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-stone-700">
                Start date
                <input
                  type="date"
                  value={closedStartDate}
                  min={restaurantCalendarDate()}
                  onChange={(e) => {
                    const start = e.target.value;
                    setClosedStartDate(start);
                    if (!closedEndDate || closedEndDate < start) setClosedEndDate(start);
                  }}
                  className="mt-1 min-h-11 w-full rounded-lg border border-stone-200 px-3 py-2.5 text-base"
                />
              </label>
              <label className="text-sm font-medium text-stone-700">
                End date
                <input
                  type="date"
                  value={closedEndDate}
                  min={closedStartDate || restaurantCalendarDate()}
                  onChange={(e) => setClosedEndDate(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-stone-200 px-3 py-2.5 text-base"
                />
              </label>
            </div>
            {closedStartDate && closedEndDate && (
              <p className="mt-2 text-sm font-medium text-stone-700">
                Duration: {formatSpecialClosureLabel({ start: closedStartDate, end: closedEndDate })}
              </p>
            )}
            <label className="mt-2 block text-sm font-medium text-stone-700">
              Banner message (optional)
              <input
                type="text"
                value={closedMessage}
                onChange={(e) => setClosedMessage(e.target.value)}
                placeholder="Closed for vacation — reopening Jan 2"
                className="mt-1 min-h-11 w-full rounded-lg border border-stone-200 px-3 py-2.5 text-base"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                if (!closedStartDate || !closedEndDate || closedEndDate < closedStartDate) {
                  setSettingsMessage("Choose a valid start and end date.");
                  return;
                }
                const next: SpecialClosedPeriod = {
                  start: closedStartDate,
                  end: closedEndDate,
                  message: closedMessage.trim() || undefined,
                };
                const today = restaurantCalendarDate();
                updateSpecialClosedPeriods(
                  [...specialClosedPeriods, next]
                    .filter((period) => period.end >= today)
                    .sort((a, b) => a.start.localeCompare(b.start))
                );
                setClosedStartDate("");
                setClosedEndDate("");
                setClosedMessage("");
                setSettingsMessage("Closed period saved.");
              }}
              className="mt-3 min-h-11 rounded-xl bg-stone-900 px-4 py-2.5 text-base font-semibold text-white"
            >
              Add closed period
            </button>
            <div className="mt-3 flex flex-wrap gap-2">
              {specialClosedPeriods.map((period) => (
                <button
                  key={`${period.start}-${period.end}-${period.message ?? ""}`}
                  type="button"
                  onClick={() =>
                    updateSpecialClosedPeriods(
                      specialClosedPeriods.filter(
                        (entry) =>
                          !(
                            entry.start === period.start &&
                            entry.end === period.end &&
                            entry.message === period.message
                          )
                      )
                    )
                  }
                  className="min-h-11 rounded-xl bg-red-50 px-3.5 py-2 text-left text-base font-medium text-red-700"
                >
                  {formatSpecialClosureLabel(period)}
                  {period.message ? ` · ${period.message}` : ""} ×
                </button>
              ))}
              {!specialClosedPeriods.length && (
                <p className="text-sm text-stone-500">No special closed dates.</p>
              )}
            </div>
          </section>

        </div>
      )}

      {tab === "soldout" && (
        <div className="mt-6 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-bold text-stone-900">Sold out items</h2>
            <button
              type="button"
              onClick={() => setTab("orders")}
              className="min-h-11 rounded-xl border border-stone-300 px-4 py-2.5 text-base font-semibold text-stone-700 hover:bg-stone-50"
            >
              Back to orders
            </button>
          </div>
          <p className="text-sm text-stone-600">Mark items unavailable on the customer menu.</p>
          <div className="space-y-6">
            {menu?.sections.map((menuSection) => (
              <div key={menuSection.id}>
                <h3
                  className={`mb-3 text-base font-bold ${
                    menuSection.slug === "gluten-free" ? "text-blue-900" : "text-stone-900"
                  }`}
                >
                  {toDisplayName(menuSection.name)}
                </h3>
                <div className="space-y-3">
                  {menuItemsByCategory
                    .filter(({ section }) => section?.id === menuSection.id)
                    .map(({ category, section, items }) => {
                      const expanded = expandedSoldOutCategory === category.id;
                      const soldOutCount = items.filter((item) =>
                        soldOutIds.includes(item.id)
                      ).length;
                      const isGFCategory = section?.slug === "gluten-free";

                      return (
                        <div
                          key={category.id}
                          className={`rounded-xl border bg-white ${
                            isGFCategory ? "border-blue-200 bg-blue-50/40" : "border-stone-200"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSoldOutCategory(expanded ? null : category.id)
                            }
                            className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                          >
                            <span
                              className={`font-semibold ${
                                isGFCategory ? "text-blue-950" : "text-stone-900"
                              }`}
                            >
                              {toDisplayName(category.name)}
                            </span>
                            <span className="text-sm text-stone-500">
                              {soldOutCount > 0
                                ? `${soldOutCount} sold out`
                                : `${items.length} items`}
                            </span>
                          </button>

                          {expanded && (
                            <div className="flex flex-wrap gap-2 border-t border-stone-100 p-4">
                              {items.map((item: MenuItem) => {
                                const soldOut = soldOutIds.includes(item.id);
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => toggleSoldOut(item.id)}
                                    className={`min-h-11 rounded-xl px-3.5 py-2 text-base font-medium ${
                                      soldOut
                                        ? isGFCategory
                                          ? "bg-blue-200 text-blue-950 ring-1 ring-blue-400"
                                          : "bg-red-100 text-red-800 ring-1 ring-red-200"
                                        : isGFCategory
                                          ? "bg-blue-100 text-blue-900 ring-1 ring-blue-300"
                                          : "bg-stone-100 text-stone-700"
                                    }`}
                                  >
                                    {toDisplayName(item.name)}
                                    {soldOut ? " · Sold out" : ""}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
