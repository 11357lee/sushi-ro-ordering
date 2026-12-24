"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ORDERING_DISABLED_START, TAX_RATE } from "@/lib/constants";
import { toggleCondimentExtra, useCartStore } from "@/lib/cart-store";
import { LABEL_COLORS } from "@/types";
import type { Label, MenuData } from "@/types";
import {
  calcLineTotal,
  formatPrice,
  generateBusinessPickupSlots,
  getOrderingDisabledMessage,
  getWaitingTimeText,
  isPauseActive,
  isRestaurantOpen,
  isVacationClosure,
  toCustomerItemName,
  toDisplayName,
} from "@/lib/utils";

const ITEM_LABEL_CLASS =
  "ml-0.5 inline-block whitespace-nowrap rounded-full px-1 py-0.5 align-middle text-[10px] font-medium leading-none";

export function CartPageClient() {
  const {
    items,
    extras,
    pickupType,
    pickupTime,
    updateQuantity,
    removeItem,
    setExtras,
    setPickup,
    clearCart,
    subtotal,
    tax,
    total,
  } = useCartStore();

  const [pickupSlots, setPickupSlots] = useState<{ value: string; label: string }[]>([]);
  const [canAsap, setCanAsap] = useState(true);
  const [orderingDisabled, setOrderingDisabled] = useState(false);
  const [pickupNotice, setPickupNotice] = useState("");
  const [waitingMinutes, setWaitingMinutes] = useState<number | null>(null);
  const [labelsByItemId, setLabelsByItemId] = useState<Record<string, Label[]>>({});

  useEffect(() => {
    let cancelled = false;

    const refresh = () => {
      fetch("/api/settings", { cache: "no-store" })
        .then((r) => r.json())
        .then((data) => {
          if (cancelled) return;
          const settings = data.settings;
          const testMode = Boolean(settings?.test_mode);
          const openNow = settings ? isRestaurantOpen(settings) : true;
          const paused = isPauseActive(settings?.pause_until);
          const disabledNow = Boolean(data.orderingDisabled) && !testMode;
          // Same-day pickup only (even in test mode).
          const nextSlots = generateBusinessPickupSlots({
            closingTime: ORDERING_DISABLED_START,
            days: 1,
          });
          setPickupSlots(nextSlots);
          setOrderingDisabled(disabledNow);
          setCanAsap(openNow && !paused);
          if (data.waitingTime?.minutes != null) {
            setWaitingMinutes(Number(data.waitingTime.minutes));
          }
          setPickupNotice(
            disabledNow
              ? getOrderingDisabledMessage(new Date(), settings) ??
                "Online ordering is closed right now."
              : openNow && !paused
              ? ""
              : "ASAP is unavailable while service is paused or outside business hours. Please choose Later."
          );
          if ((!openNow || paused) && pickupType === "asap" && nextSlots[0]) {
            setPickup("scheduled", nextSlots[0].value);
          } else if (pickupType === "scheduled" && !nextSlots.length) {
            setPickup("asap", null);
          }
        })
        .catch(() => {
          /* ignore */
        });
    };

    refresh();
    const interval = setInterval(refresh, 10000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [pickupType, setPickup]);

  useEffect(() => {
    fetch("/api/menu")
      .then((r) => r.json())
      .then((menu: MenuData) => {
        const next: Record<string, Label[]> = {};
        for (const item of menu.items ?? []) {
          next[item.id] = item.labels ?? [];
        }
        setLabelsByItemId(next);
      })
      .catch(() => undefined);
  }, []);

  const handleCondiment = (
    key:
      | "extraWasabi"
      | "extraGinger"
      | "extraSoySauce"
      | "noWasabi"
      | "noGinger"
      | "noSoySauce"
  ) => {
    setExtras(toggleCondimentExtra(extras, key));
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <h1 className="text-2xl font-bold text-stone-900">Your cart is empty</h1>
        <p className="mt-2 text-stone-600">Add some delicious sushi to get started.</p>
        <Link
          href="/"
          className="mt-5 inline-block rounded-lg bg-stone-900 px-5 py-2.5 font-semibold text-white hover:bg-stone-800"
        >
          Browse menu
        </Link>
      </div>
    );
  }

  const condimentRows = [
    { extra: "extraWasabi" as const, no: "noWasabi" as const, label: "Wasabi" },
    { extra: "extraGinger" as const, no: "noGinger" as const, label: "Ginger" },
    { extra: "extraSoySauce" as const, no: "noSoySauce" as const, label: "Soy sauce" },
  ];

  return (
    <div className="mx-auto max-w-6xl px-3 py-3 sm:px-4 sm:py-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">Your cart</h1>
        <div className="flex items-center gap-3">
          <Link href="/" className="text-sm font-medium text-teal-700 hover:text-teal-800">
            Order more
          </Link>
          <button
            type="button"
            onClick={clearCart}
            className="text-sm font-medium text-red-600 hover:text-red-700"
          >
            Clear cart
          </button>
        </div>
      </div>

      <div className="mt-3 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(19rem,22rem)] lg:items-start lg:gap-6">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {items.map((item) => {
          const isGF = item.sectionSlug === "gluten-free";
          const labels = item.labels?.length ? item.labels : labelsByItemId[item.menuItemId] ?? [];
          return (
            <div
              key={item.cartId}
              className={`rounded-lg border px-2.5 py-2 ${
                isGF ? "border-purple-300 bg-purple-50/50" : "border-stone-200 bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold leading-snug text-stone-900">
                    <span>{toCustomerItemName(item.name)}</span>
                    {labels.map((label) => (
                      <span
                        key={label.id}
                        className={`${ITEM_LABEL_CLASS} ${LABEL_COLORS[label.slug] ?? "bg-stone-100 text-stone-700"}`}
                      >
                        {label.name}
                      </span>
                    ))}
                    {isGF && (
                      <span className="ml-0.5 whitespace-nowrap text-[11px] font-medium text-purple-800">
                        Gluten free
                      </span>
                    )}
                  </h3>
                  {item.selectedOptions.length > 0 && (
                    <p className="mt-0.5 text-xs text-stone-600">
                      {item.selectedOptions.map((o) => toDisplayName(o.name)).join(", ")}
                    </p>
                  )}
                  {item.specialRequest && (
                    <p className="mt-0.5 text-xs italic text-stone-500">{item.specialRequest}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.cartId)}
                  className="shrink-0 text-xs text-red-600 hover:text-red-700"
                >
                  Remove
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <div className="flex items-center rounded-md border border-stone-200">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.cartId, item.quantity - 1)}
                    className="px-2 py-1 text-sm text-stone-600"
                  >
                    −
                  </button>
                  <span className="min-w-[1.5rem] text-center text-xs">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.cartId, item.quantity + 1)}
                    className="px-2 py-1 text-sm text-stone-600"
                  >
                    +
                  </button>
                </div>
                <span className="text-sm font-semibold">
                  {formatPrice(calcLineTotal(item.price, item.quantity, item.selectedOptions))}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="lg:sticky lg:top-[calc(var(--site-header-height,37px)+1rem)]">
      <section className="mt-3 rounded-lg border border-stone-200 bg-white px-3 py-2.5 lg:mt-0">
        <h2 className="text-sm font-semibold text-stone-900">Pickup time</h2>
        {waitingMinutes != null && (
          <p className="mt-1 text-xs font-medium text-teal-800">
            {getWaitingTimeText(waitingMinutes)}
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setPickup("asap", null)}
            disabled={!canAsap}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              pickupType === "asap"
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-700 hover:bg-stone-200 disabled:cursor-not-allowed disabled:opacity-50"
            }`}
          >
            ASAP
          </button>
          <button
            type="button"
            onClick={() =>
              setPickup("scheduled", pickupTime ?? pickupSlots[0]?.value ?? null)
            }
            disabled={orderingDisabled || pickupSlots.length === 0}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              pickupType === "scheduled"
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-700 hover:bg-stone-200 disabled:cursor-not-allowed disabled:opacity-50"
            }`}
          >
            Later
          </button>
        </div>
        {pickupNotice && <p className="mt-1.5 text-xs text-amber-700">{pickupNotice}</p>}
        {!orderingDisabled && pickupSlots.length === 0 && (
          <p className="mt-1.5 text-xs text-amber-700">
            Later pickup is not available for the rest of today.
          </p>
        )}
        {pickupType === "scheduled" && (
          <select
            value={pickupTime ?? ""}
            onChange={(e) => setPickup("scheduled", e.target.value)}
            className="mt-2 w-full rounded-md border border-stone-200 px-2.5 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
          >
            {pickupSlots.map((slot) => (
              <option key={slot.value} value={slot.value}>
                {slot.label}
              </option>
            ))}
          </select>
        )}
      </section>

      <section className="mt-2 rounded-lg border border-stone-200 bg-white px-3 py-2.5">
        <h2 className="text-sm font-semibold text-stone-900">Cutlery</h2>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setExtras({ cutlery: false, cutleryQuantity: 0 })}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              !extras.cutlery ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700"
            }`}
          >
            No cutlery
          </button>
          <button
            type="button"
            onClick={() =>
              setExtras({ cutlery: true, cutleryQuantity: extras.cutleryQuantity || 1 })
            }
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              extras.cutlery ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700"
            }`}
          >
            Yes cutlery
          </button>
          {extras.cutlery && (
            <div className="flex items-center rounded-md border border-stone-200">
              <button
                type="button"
                onClick={() =>
                  setExtras({ cutleryQuantity: Math.max(1, extras.cutleryQuantity - 1) })
                }
                className="px-2 py-0.5 text-sm"
              >
                −
              </button>
              <span className="px-1.5 text-xs">{extras.cutleryQuantity}</span>
              <button
                type="button"
                onClick={() => setExtras({ cutleryQuantity: extras.cutleryQuantity + 1 })}
                className="px-2 py-0.5 text-sm"
              >
                +
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="mt-2 rounded-lg border border-stone-200 bg-white px-3 py-2.5">
        <h2 className="text-sm font-semibold text-stone-900">Extras</h2>
        <div className="mt-1.5 space-y-1.5">
          {condimentRows.map(({ extra, no, label }) => (
            <div key={label} className="flex flex-wrap items-center gap-1.5">
              <span className="w-16 text-xs text-stone-600">{label}</span>
              <button
                type="button"
                onClick={() => handleCondiment(extra)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  extras[extra]
                    ? "bg-teal-600 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                Extra
              </button>
              <button
                type="button"
                onClick={() => handleCondiment(no)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  extras[no]
                    ? "bg-stone-700 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                No
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-2 rounded-lg border border-stone-200 bg-white px-3 py-2.5">
        <h2 className="text-sm font-semibold text-stone-900">Special instructions</h2>
        <textarea
          value={extras.specialInstructions}
          onChange={(e) => setExtras({ specialInstructions: e.target.value })}
          placeholder="Without your instructions, we pack each order’s rolls our usual way. If you want containers separated in a specific way, please let us know."
          rows={5}
          className="mt-1.5 min-h-[7.5rem] w-full resize-y rounded-md border border-stone-200 px-2.5 py-2 text-sm leading-5 focus:border-teal-500 focus:outline-none"
        />
      </section>

      <div className="mt-3 space-y-1 border-t border-stone-200 pt-3 text-sm">
        <div className="flex justify-between">
          <span className="text-stone-600">Subtotal</span>
          <span>{formatPrice(subtotal())}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-stone-600">Tax ({Math.round(TAX_RATE * 100)}%)</span>
          <span>{formatPrice(tax())}</span>
        </div>
        <div className="flex justify-between text-base font-bold text-stone-900">
          <span>Total</span>
          <span>{formatPrice(total())}</span>
        </div>
      </div>

      {orderingDisabled ? (
        <button
          type="button"
          disabled
          className="mt-3 block w-full rounded-lg bg-stone-400 py-2.5 text-center text-base font-semibold text-white"
        >
          {isVacationClosure()
            ? "Ordering unavailable during vacation"
            : "Ordering unavailable until 6:00 AM"}
        </button>
      ) : (
        <Link
          href="/checkout"
          className="mt-3 block w-full rounded-lg bg-stone-900 py-2.5 text-center text-base font-semibold text-white hover:bg-stone-800"
        >
          Continue to checkout
        </Link>
      )}
      <Link
        href="/"
        className="mt-2 block w-full rounded-lg border border-stone-300 py-2 text-center text-sm font-semibold text-stone-800 hover:bg-stone-50"
      >
        Order more
      </Link>
      </div>
      </div>
    </div>
  );
}
