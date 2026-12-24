import {
  addMinutes,
  format,
  isSunday,
  isWithinInterval,
  setHours,
  setMinutes,
  setSeconds,
} from "date-fns";
import type { CartItem, Order, RestaurantSettings, SelectedOption, SpecialClosedPeriod } from "@/types";
import {
  BUSINESS_HOURS,
  CLOSE_BANNER_END,
  CLOSE_BANNER_START,
  ORDERING_DISABLED_END,
  ORDERING_DISABLED_START,
  RESTAURANT_TIMEZONE,
  TAX_RATE,
  VACATION_CLOSURE_END,
  VACATION_CLOSURE_START,
  VACATION_NOTICE_MESSAGE,
} from "@/lib/constants";

export function formatPrice(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function formatPhoneDisplay(phone: string): string {
  const digits = normalizePhone(phone);
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return phone;
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
}

export function formatPhoneInput(value: string): string {
  const digits = normalizePhone(value).slice(0, 10);
  if (!digits) return "";
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/** Cursor index in a formatted phone string for N digits typed before the cursor. */
export function phoneCursorForDigitCount(formatted: string, digitCount: number): number {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    if (/\d/.test(formatted[i]!)) {
      seen += 1;
      if (seen >= digitCount) return i + 1;
    }
  }
  return formatted.length;
}

export function toDisplayName(text: string): string {
  if (!text) return "";
  return text
    .split(/\s+/)
    .map((word) => {
      if (!word) return word;
      if (word.includes("'")) {
        const parts = word.split("'");
        return parts
          .map((p, i) =>
            i === 0
              ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()
              : p.toLowerCase()
          )
          .join("'");
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

/** Customer-facing menu titles: hide redundant (GF) when the gluten-free tag/section already shows it. */
export function toCustomerItemName(text: string): string {
  if (!text) return "";
  return toDisplayName(text)
    .replace(/\s*\(\s*gf\s*\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Short kitchen label for admin order lines.
 * "Tuna — Torched red tuna…" → "Tuna"
 * "Chicken cutlet with spicy sauce" → "Chicken cutlet"
 * "Tempura (3 vegetables and 1 Shrimp)" → "Tempura"
 */
export function toAdminOptionLabel(text: string): string {
  if (!text) return "";
  let short = text.split(/\s*[—–]\s*|\s+-\s+/)[0] ?? text;
  short = short.replace(/\s*\([^)]*\)\s*/g, " ");
  short = short.replace(/\s+with\s+.+$/i, "");
  short = short.replace(/\s{2,}/g, " ").trim();
  return toDisplayName(short);
}

function optionNameKey(name: string): string {
  return name.trim().toLowerCase();
}

const BENTO_MEAT_OPTION_NAMES = new Set(
  [
    "Chicken Teriyaki",
    "Beef Teriyaki",
    "Salmon Teriyaki",
    "Shrimp Teriyaki",
    "Chicken cutlet with spicy sauce",
    "Pork cutlet with spicy sauce",
    "Fish cutlet with spicy sauce",
    "Chicken cutlet",
    "Pork cutlet",
    "Fish cutlet",
    "Unagi",
    "Grilled Mackerel",
  ].map(optionNameKey)
);

const BENTO_SIDE_OPTION_NAMES = new Set(
  [
    "Maki (3 California and 3 BBQ Salmon)",
    "Tempura (3 vegetables and 1 Shrimp)",
    "Vegetable Gyoza",
    "Vegetable Spring Roll",
    "Maki (6 cucumber-avocado)",
    "Vegetable Tempura",
  ].map(optionNameKey)
);

export function isBentoMeatOptionName(name: string): boolean {
  const key = optionNameKey(name);
  return BENTO_MEAT_OPTION_NAMES.has(key) || key.includes("cutlet");
}

export function isBentoSideOptionName(name: string): boolean {
  return BENTO_SIDE_OPTION_NAMES.has(optionNameKey(name));
}

/**
 * Admin line parts for an order item.
 * Bento Box + Chicken cutlet + Maki → title "Chicken Cutlet Bento Box", options "Maki"
 */
export function formatAdminOrderItemParts(item: {
  name: string;
  selected_options?: { name: string }[] | null;
}): { title: string; optionSummary: string } {
  const options = item.selected_options ?? [];
  const normalizedName = item.name.trim().toLowerCase();

  if (normalizedName === "bento box") {
    const meat = options.find((o) => isBentoMeatOptionName(o.name));
    const side = options.find((o) => isBentoSideOptionName(o.name));
    const rest = options.filter((o) => o !== meat && o !== side);
    const meatLabel = meat ? toAdminOptionLabel(meat.name) : "";
    const title = meatLabel
      ? `${meatLabel} Bento Box`
      : toDisplayName(item.name);
    const optionSummary = [side, ...rest]
      .filter(Boolean)
      .map((o) => toAdminOptionLabel(o!.name))
      .filter(Boolean)
      .join(", ");
    return { title, optionSummary };
  }

  if (normalizedName.includes("veggie bento")) {
    const side = options.find((o) => isBentoSideOptionName(o.name));
    const rest = options.filter((o) => o !== side);
    const optionSummary = [side, ...rest]
      .filter(Boolean)
      .map((o) => toAdminOptionLabel(o!.name))
      .filter(Boolean)
      .join(", ");
    return { title: toDisplayName(item.name), optionSummary };
  }

  const optionSummary = options
    .map((o) => toAdminOptionLabel(o.name))
    .filter(Boolean)
    .join(", ");
  return { title: toDisplayName(item.name), optionSummary };
}

export function calcLineTotal(
  price: number,
  quantity: number,
  options: SelectedOption[]
): number {
  const optionTotal = options.reduce((sum, o) => sum + o.price_modifier, 0);
  return (price + optionTotal) * quantity;
}

export function calcCartSubtotal(items: CartItem[]): number {
  return items.reduce(
    (sum, item) =>
      sum + calcLineTotal(item.price, item.quantity, item.selectedOptions),
    0
  );
}

export function calcTax(subtotal: number, rate = TAX_RATE): number {
  return Math.round(subtotal * rate * 100) / 100;
}

export function calcTotal(subtotal: number, rate = TAX_RATE): number {
  return Math.round((subtotal + calcTax(subtotal, rate)) * 100) / 100;
}

export function formatPickupTime(iso: string | null, timezone = RESTAURANT_TIMEZONE): string {
  if (!iso) return "As soon as possible";
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: timezone,
  }).format(new Date(iso));
}

export function formatOrderDate(iso: string, timezone = RESTAURANT_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: timezone,
  }).format(new Date(iso));
}

function parseTimeOnDate(timeStr: string, ref: Date): Date {
  const [h, m] = timeStr.split(":").map(Number);
  return setSeconds(setMinutes(setHours(ref, h), m), 0);
}

function restaurantWallClock(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: RESTAURANT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second")
  );
}

export function isWithinBusinessHours(now = new Date()): boolean {
  const localNow = restaurantWallClock(now);
  const hours = isSunday(localNow) ? BUSINESS_HOURS.sunday : BUSINESS_HOURS.weekday;
  const open = parseTimeOnDate(hours.open, localNow);
  const close = parseTimeOnDate(hours.close, localNow);
  return isWithinInterval(localNow, { start: open, end: close });
}

export function isPauseActive(pauseUntil: string | null | undefined): boolean {
  if (!pauseUntil) return false;
  return new Date(pauseUntil) > new Date();
}

export function normalizeSpecialClosedPeriods(
  raw: (string | SpecialClosedPeriod)[] | undefined
): SpecialClosedPeriod[] {
  if (!raw?.length) return [];
  return raw.map((entry) => {
    if (typeof entry === "string") return { start: entry, end: entry };
    return { start: entry.start, end: entry.end, message: entry.message };
  });
}

export function isDateInSpecialClosure(
  dateKey: string,
  periods: SpecialClosedPeriod[]
): boolean {
  return periods.some((period) => dateKey >= period.start && dateKey <= period.end);
}

export function getActiveSpecialClosure(
  settings: Pick<RestaurantSettings, "special_closed_dates">,
  now = new Date()
): SpecialClosedPeriod | null {
  const dateKey = restaurantCalendarDate(now);
  const periods = normalizeSpecialClosedPeriods(settings.special_closed_dates);
  return periods.find((period) => isDateInSpecialClosure(dateKey, [period])) ?? null;
}

export function formatSpecialClosureLabel(period: SpecialClosedPeriod): string {
  if (period.start === period.end) return period.start;
  return `${period.start} to ${period.end}`;
}

export function isTestModeOn(
  settings?: Pick<RestaurantSettings, "test_mode"> | null
): boolean {
  return Boolean(settings?.test_mode);
}

export function isRestaurantOpen(
  settings: Pick<
    RestaurantSettings,
    "pause_until" | "closing_time" | "timezone" | "special_closed_dates" | "test_mode"
  >,
  now = new Date()
): boolean {
  if (isTestModeOn(settings)) return true;
  if (isPauseActive(settings.pause_until)) return false;
  const dateKey = restaurantCalendarDate(now);
  const periods = normalizeSpecialClosedPeriods(settings.special_closed_dates);
  if (isDateInSpecialClosure(dateKey, periods)) return false;
  return isWithinBusinessHours(now);
}

export function isVacationClosure(now = new Date()): boolean {
  const dateKey = restaurantCalendarDate(now);
  return dateKey >= VACATION_CLOSURE_START && dateKey <= VACATION_CLOSURE_END;
}

export function getOrderingDisabledMessage(
  now = new Date(),
  settings?: Pick<RestaurantSettings, "test_mode"> | null
): string | null {
  if (!isOrderingDisabled(now, settings)) return null;
  if (isVacationClosure(now)) return VACATION_NOTICE_MESSAGE;
  return "Online ordering is closed from 8:45 PM to 6:00 AM. Please order again after 6:00 AM.";
}

export function isOrderingDisabled(
  now = new Date(),
  settings?: Pick<RestaurantSettings, "test_mode"> | null
): boolean {
  if (isTestModeOn(settings)) return false;
  if (isVacationClosure(now)) return true;
  const localNow = restaurantWallClock(now);
  const start = parseTimeOnDate(ORDERING_DISABLED_START, localNow);
  const end = parseTimeOnDate(ORDERING_DISABLED_END, localNow);
  return localNow >= start || localNow < end;
}

/** Countdown banner from 8:30 PM until 9:45 PM Toronto time. */
export function getWebpageClosingBanner(
  now = new Date(),
  settings?: Pick<RestaurantSettings, "test_mode"> | null
): { show: boolean; minutesLeft: number; closed: boolean } {
  if (isTestModeOn(settings)) return { show: false, minutesLeft: 0, closed: false };
  const localNow = restaurantWallClock(now);
  const bannerStart = parseTimeOnDate(CLOSE_BANNER_START, localNow);
  const webpageClose = parseTimeOnDate(ORDERING_DISABLED_START, localNow);
  const bannerEnd = parseTimeOnDate(CLOSE_BANNER_END, localNow);
  if (localNow < bannerStart || localNow >= bannerEnd) {
    return { show: false, minutesLeft: 0, closed: false };
  }
  if (localNow >= webpageClose) {
    return { show: true, minutesLeft: 0, closed: true };
  }
  const minutesLeft = Math.max(1, Math.ceil((webpageClose.getTime() - localNow.getTime()) / 60000));
  return { show: true, minutesLeft, closed: false };
}

export function generateScheduledPickupSlots(
  closingTime = "21:00:00",
  leadMinutes = 60
): { value: string; label: string }[] {
  return generateBusinessPickupSlots({ closingTime, leadMinutes });
}

/** Same-day Later pickup slots only (no next-day options). */
export function generateBusinessPickupSlots({
  closingTime = "21:00:00",
  leadMinutes = 60,
  // Kept for call-site compatibility; multi-day pickup is not offered.
  days: _days = 1,
}: {
  closingTime?: string;
  leadMinutes?: number;
  days?: number;
} = {}): { value: string; label: string }[] {
  void _days;
  const now = new Date();
  const [closeHour, closeMinute] = closingTime.split(":").map(Number);
  const slots: { value: string; label: string }[] = [];

  const day = now;
  const hours = isSunday(day) ? BUSINESS_HOURS.sunday : BUSINESS_HOURS.weekday;
  const open = parseTimeOnDate(hours.open, day);
  const close = setSeconds(setMinutes(setHours(day, closeHour), closeMinute), 0);
  const earliest = addMinutes(now, leadMinutes);
  const start = earliest > open ? earliest : open;
  const roundedMinutes = Math.ceil(start.getMinutes() / 15) * 15;
  let slot = setSeconds(setMinutes(setHours(start, start.getHours()), roundedMinutes), 0);

  while (slot <= close) {
    slots.push({
      value: slot.toISOString(),
      label: `Today ${format(slot, "h:mm a")}`,
    });
    slot = addMinutes(slot, 15);
  }

  return slots;
}

export const generatePickupSlots = generateScheduledPickupSlots;

export function getWaitingTimeText(minutes: number): string {
  const map: Record<number, string> = {
    15: "Approx. 15 min wait",
    30: "Approx. 30 min wait",
    60: "Approx. 1 hour wait",
    120: "Approx. 2 hour wait",
  };
  return map[minutes] ?? `${minutes} min wait`;
}

/** Whole minutes until today's restaurant closing time (Toronto wall clock). */
export function minutesUntilClosing(
  closingTime = "21:00:00",
  now = new Date()
): number {
  const localNow = restaurantWallClock(now);
  const [h, m, s = 0] = closingTime.split(":").map(Number);
  const close = setSeconds(setMinutes(setHours(localNow, h), m ?? 0), s || 0);
  const diffMs = close.getTime() - localNow.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 60000);
}

/**
 * Last ~30 minutes before close (e.g. 8:30–8:45 when close is 9:00 and
 * online ordering stops at 8:45). Used for the checkout closing reminder.
 */
export function isNearClosingForCheckout(
  closingTime = "21:00:00",
  now = new Date(),
  settings?: Pick<RestaurantSettings, "test_mode"> | null
): { near: boolean; minutesLeft: number } {
  if (isTestModeOn(settings)) return { near: false, minutesLeft: 0 };
  if (isOrderingDisabled(now, settings)) return { near: false, minutesLeft: 0 };
  const minutesLeft = minutesUntilClosing(closingTime, now);
  return { near: minutesLeft > 0 && minutesLeft <= 30, minutesLeft };
}

export function canCustomerCancelOrder(
  order: Order,
  waitingMinutes: number
): boolean {
  if (order.status !== "accepted" && order.status !== "pending") return false;
  if (order.cancel_window_expires_at) {
    return new Date(order.cancel_window_expires_at) > new Date();
  }
  if (waitingMinutes <= 60) return false;
  if (!order.pickup_time) return true;
  const pickup = new Date(order.pickup_time);
  const cutoff = addMinutes(new Date(), 30);
  return pickup > cutoff;
}

export function restaurantCalendarDate(value: string | Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: RESTAURANT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(typeof value === "string" ? new Date(value) : value);
}

/** UTC instant for a Toronto wall-clock date and time (`YYYY-MM-DD`, `HH:MM[:SS]`). */
export function restaurantDateTime(dateKey: string, time: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute, second = 0] = time.split(":").map(Number);
  const desired = Date.UTC(year, (month ?? 1) - 1, day ?? 1, hour ?? 0, minute ?? 0, second ?? 0);
  let utc = desired;
  for (let i = 0; i < 3; i += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: RESTAURANT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(utc));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const wallAsUtc = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") === 24 ? 0 : get("hour"),
      get("minute"),
      get("second")
    );
    utc += desired - wallAsUtc;
  }
  return new Date(utc);
}

/** Today's restaurant closing instant in America/Toronto. */
export function closingTimeToday(closingTime = "21:00:00", now = new Date()): Date {
  return restaurantDateTime(restaurantCalendarDate(now), closingTime);
}

export function isOrderFromToday(iso: string): boolean {
  return restaurantCalendarDate(iso) === restaurantCalendarDate(new Date());
}

/** UTC instant for midnight at the start of the restaurant's local calendar day. */
export function restaurantStartOfToday(now = new Date()): Date {
  const today = restaurantCalendarDate(now);
  let t = now.getTime();
  while (restaurantCalendarDate(new Date(t)) === today) {
    t -= 60 * 60 * 1000;
  }
  while (restaurantCalendarDate(new Date(t)) !== today) {
    t += 60 * 1000;
  }
  return new Date(t);
}

export function cartItemKey(
  menuItemId: string,
  options: SelectedOption[],
  specialRequest: string
): string {
  const optKey = options
    .map((o) => o.id)
    .sort()
    .join("-");
  return `${menuItemId}:${optKey}:${specialRequest.trim()}`;
}

/** Admin kitchen display order — regular items first, then gluten-free, grouped by category. */
const ADMIN_ITEM_CATEGORY_ORDER: Record<string, number> = {
  appetizer: 1,
  "appetizer-salad": 1,
  "gf-appetizer": 1,
  "gf-appetizer-salad": 1,
  soup: 2,
  salad: 2,
  "nigiri-sashimi": 3,
  "gf-nigiri-sashimi": 3,
  "traditional-roll": 4,
  "gf-traditional-roll": 4,
  "vegetable-roll": 5,
  "gf-vegetable-roll": 5,
  "fusion-roll": 6,
  "gf-fusion-roll": 6,
  moriawase: 7,
  "moriawase-tray": 7,
  "gf-moriawase": 7,
  "sushi-pizza-bento-box": 8,
  ramen: 9,
  dessert: 10,
  "drinks-extra": 11,
  "gf-drinks-extra": 11,
};

function adminCategorySortKey(
  categorySlug: string | undefined,
  isGlutenFree: boolean
): [number, number, string] {
  const order = ADMIN_ITEM_CATEGORY_ORDER[categorySlug ?? ""] ?? 99;
  return [isGlutenFree ? 1 : 0, order, categorySlug ?? "zzz"];
}

export function sortOrderItemsForAdmin(
  items: NonNullable<Order["order_items"]>,
  menuItemsById?: Map<string, { categorySlug: string; categorySort?: number }>
): NonNullable<Order["order_items"]> {
  return [...items].sort((a, b) => {
    const aIsGF = a.section_slug === "gluten-free";
    const bIsGF = b.section_slug === "gluten-free";
    const aMeta = menuItemsById?.get(a.menu_item_id ?? "");
    const bMeta = menuItemsById?.get(b.menu_item_id ?? "");
    const aCat = aMeta?.categorySlug;
    const bCat = bMeta?.categorySlug;
    const [aSection, aFallback, aSlug] = adminCategorySortKey(aCat, aIsGF);
    const [bSection, bFallback, bSlug] = adminCategorySortKey(bCat, bIsGF);
    const aOrder = aMeta?.categorySort ?? aFallback;
    const bOrder = bMeta?.categorySort ?? bFallback;
    if (aSection !== bSection) return aSection - bSection;
    if (aOrder !== bOrder) return aOrder - bOrder;
    if (aSlug !== bSlug) return aSlug.localeCompare(bSlug);
    return a.name.localeCompare(b.name);
  });
}

export function orderItemsToCartItems(
  orderItems: Order["order_items"]
): Omit<import("@/types").CartItem, "cartId">[] {
  if (!orderItems) return [];
  return orderItems.map((item) => ({
    menuItemId: item.menu_item_id ?? item.id,
    name: item.name,
    price: item.unit_price,
    quantity: item.quantity,
    sectionSlug: item.section_slug,
    sectionName: item.section_slug === "gluten-free" ? "Gluten Free" : "Menu",
    accentColor: item.section_slug === "gluten-free" ? "#0d9488" : "#1a1a1a",
    selectedOptions: item.selected_options ?? [],
    specialRequest: item.special_request ?? "",
  }));
}
