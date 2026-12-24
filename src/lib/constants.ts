export const TAX_RATE = 0.13;

export const RESTAURANT_PHONE = "+1 (613) 724-6088";
export const RESTAURANT_PHONE_LINK = "+16137246088";

export const BUSINESS_HOURS = {
  weekday: { open: "11:30", close: "21:00" },
  sunday: { open: "12:00", close: "21:00" },
} as const;

export const RESTAURANT_TIMEZONE = "America/Toronto";
export const ORDERING_DISABLED_START = "20:45";
export const ORDERING_DISABLED_END = "06:00";
/** Small closing countdown banner window, America/Toronto. */
export const CLOSE_BANNER_START = "20:30";
export const CLOSE_BANNER_END = "21:45";
/** Vacation closure in America/Toronto calendar dates (inclusive). */
export const VACATION_CLOSURE_START = "2026-12-01";
export const VACATION_CLOSURE_END = "2027-01-31";
export const VACATION_CLOSURE_MESSAGE =
  "We are not accepting orders in December and January, as we are leaving for vacation.";
export const VACATION_TESTING_MESSAGE =
  "We are testing a new ordering system, so it might look available, but we are just testing now. Thank you!";
export const VACATION_NOTICE_MESSAGE = `${VACATION_CLOSURE_MESSAGE} ${VACATION_TESTING_MESSAGE}`;

export const CUSTOMER_SESSION_TIMEOUT_MS = 60 * 60 * 1000;
export const CART_TIMEOUT_MS = 60 * 60 * 1000;
/** Admin must accept ASAP orders within this window or they become missed. */
export const ORDER_ACCEPT_WINDOW_MS = 4 * 60 * 1000;
