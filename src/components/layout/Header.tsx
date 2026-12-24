"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ClosingCountdownBanner } from "@/components/layout/ClosingCountdownBanner";
import { useCartStore } from "@/lib/cart-store";
import { isLoggedInCustomer, useCustomerStore } from "@/lib/customer-store";
import { RESTAURANT_PHONE, RESTAURANT_PHONE_LINK } from "@/lib/constants";
import { formatPrice } from "@/lib/utils";

export function Header() {
  const router = useRouter();
  const headerRef = useRef<HTMLElement>(null);
  const [mounted, setMounted] = useState(false);
  const itemCount = useCartStore((s) => s.itemCount());
  const total = useCartStore((s) => s.total());
  const clearCart = useCartStore((s) => s.clearCart);
  const clearExpiredCart = useCartStore((s) => s.clearExpiredCart);
  const customer = useCustomerStore((s) => s.customer);
  const clearCustomer = useCustomerStore((s) => s.clearCustomer);
  const clearExpiredCustomer = useCustomerStore((s) => s.clearExpiredCustomer);
  const loggedIn = mounted && isLoggedInCustomer(customer);

  useEffect(() => {
    queueMicrotask(() => {
      clearExpiredCustomer();
      clearExpiredCart();
      setMounted(true);
    });
  }, [clearExpiredCart, clearExpiredCustomer]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const applyHeight = () => {
      document.documentElement.style.setProperty(
        "--site-header-height",
        `${header.offsetHeight}px`
      );
    };

    applyHeight();
    const observer = new ResizeObserver(applyHeight);
    observer.observe(header);
    return () => observer.disconnect();
  }, [mounted, loggedIn]);

  const logout = () => {
    clearCustomer();
    clearCart();
    router.push("/");
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-50 border-b border-stone-200 bg-white/95 pt-[env(safe-area-inset-top,0px)] backdrop-blur"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-2 py-1 min-[360px]:px-3 sm:px-4 sm:py-2">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="shrink-0 whitespace-nowrap text-sm font-bold tracking-tight text-stone-900 min-[360px]:text-base sm:text-lg"
          >
            Sushi-Ro
          </Link>
          <a
            href={`tel:${RESTAURANT_PHONE_LINK}`}
            className="hidden whitespace-nowrap text-sm text-stone-600 hover:text-stone-900 md:inline"
          >
            {RESTAURANT_PHONE}
          </a>
        </div>
        <nav className="flex min-w-0 items-center gap-0.5 sm:gap-1.5">
          {loggedIn ? (
            <button
              type="button"
              onClick={logout}
              className="whitespace-nowrap rounded-md px-1 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 min-[360px]:px-1.5 min-[360px]:text-sm sm:px-2"
            >
              Logout
            </button>
          ) : (
            <Link
              href="/login"
              className="whitespace-nowrap rounded-md px-1 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 min-[360px]:px-1.5 min-[360px]:text-sm sm:px-2"
            >
              Login
            </Link>
          )}
          <Link
            href="/tracking"
            className="whitespace-nowrap rounded-md px-1 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 min-[360px]:px-1.5 min-[360px]:text-sm sm:px-2"
          >
            Tracking
          </Link>
          <Link
            href="/cart"
            className="whitespace-nowrap rounded-md bg-stone-900 px-1.5 py-1 text-xs font-medium text-white hover:bg-stone-800 min-[360px]:px-2 min-[360px]:text-sm sm:px-2.5"
          >
            Cart{mounted && itemCount > 0 ? ` (${formatPrice(total)})` : ""}
          </Link>
        </nav>
      </div>
      <ClosingCountdownBanner />
    </header>
  );
}
