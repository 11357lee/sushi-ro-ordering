import { NextResponse } from "next/server";
import { addMinutes } from "date-fns";
import {
  dismissAllDemoOrders,
  getDemoOrder,
  getDemoWaitingTimeMinutes,
  isDemoMode,
  listDemoAdminOrders,
  setDemoPauseUntil,
  setDemoSoldOutIds,
  setDemoSpecialClosedDates,
  setDemoTestMode,
  setDemoWaitingTimeMinutes,
  updateDemoOrderStatus,
} from "@/lib/data/demo-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAdminOrders } from "@/lib/data/queries";
import { isPastAcceptWindow, MISS_STATUS_REASON } from "@/lib/order-accept-window";
import { closingTimeToday } from "@/lib/utils";
import type { OrderStatus } from "@/types";

function normalizeAdminKey(value: string | null | undefined): string {
  return (value ?? "").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
}

function verifyAdmin(request: Request): boolean {
  const key = normalizeAdminKey(request.headers.get("x-admin-key"));
  const expected = normalizeAdminKey(process.env.ADMIN_API_KEY);
  return Boolean(expected) && key === expected;
}

export async function GET(request: Request) {
  if (!verifyAdmin(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orders = isDemoMode() ? listDemoAdminOrders() : await fetchAdminOrders();
  return NextResponse.json({ orders });
}

export async function PATCH(request: Request) {
  if (!verifyAdmin(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const {
    action,
    orderId,
    status,
    pickupTime,
    prepMinutes: requestedPrepMinutes,
    statusReason,
    waitingMinutes,
    pauseDuration,
    soldOutItemIds,
    specialClosedDates,
    closingTime,
    testMode,
  } = body;

  if (action === "update_waiting_time" && waitingMinutes) {
    if (isDemoMode()) {
      setDemoWaitingTimeMinutes(Number(waitingMinutes));
      return NextResponse.json({ waitingMinutes: Number(waitingMinutes) });
    }
    const supabase = createAdminClient();
    await supabase.from("waiting_time").insert({ minutes: Number(waitingMinutes) });
    return NextResponse.json({ waitingMinutes: Number(waitingMinutes) });
  }

  if (action === "pause_service" && pauseDuration) {
    let pauseUntil: string | null = null;
    const now = new Date();

    if (pauseDuration === "rest_of_day") {
      pauseUntil = closingTimeToday(closingTime ?? "21:00:00").toISOString();
    } else if (pauseDuration === "30") {
      pauseUntil = addMinutes(now, 30).toISOString();
    } else if (pauseDuration === "60") {
      pauseUntil = addMinutes(now, 60).toISOString();
    } else if (pauseDuration === "120") {
      pauseUntil = addMinutes(now, 120).toISOString();
    } else if (pauseDuration === "clear") {
      pauseUntil = null;
    } else {
      return NextResponse.json({ error: "Invalid pause duration" }, { status: 400 });
    }

    if (isDemoMode()) {
      setDemoPauseUntil(pauseUntil);
      return NextResponse.json({ pauseUntil });
    }

    const supabase = createAdminClient();
    const { error } = await supabase
      .from("restaurant_settings")
      .update({ pause_until: pauseUntil })
      .neq("id", "00000000-0000-0000-0000-000000000000");

    if (error) {
      return NextResponse.json({ error: "Could not update pause." }, { status: 500 });
    }

    return NextResponse.json({ pauseUntil });
  }

  if (action === "update_sold_out" && Array.isArray(soldOutItemIds)) {
    if (isDemoMode()) {
      setDemoSoldOutIds(soldOutItemIds);
      return NextResponse.json({ soldOutItemIds });
    }
    const supabase = createAdminClient();
    await supabase
      .from("restaurant_settings")
      .update({ sold_out_item_ids: soldOutItemIds })
      .neq("id", "00000000-0000-0000-0000-000000000000");
    return NextResponse.json({ soldOutItemIds });
  }

  if (action === "update_special_closed_dates" && Array.isArray(specialClosedDates)) {
    if (isDemoMode()) {
      setDemoSpecialClosedDates(specialClosedDates);
      return NextResponse.json({ specialClosedDates });
    }
    const supabase = createAdminClient();
    await supabase
      .from("restaurant_settings")
      .update({ special_closed_dates: specialClosedDates })
      .neq("id", "00000000-0000-0000-0000-000000000000");
    return NextResponse.json({ specialClosedDates });
  }

  if (action === "update_test_mode" && typeof testMode === "boolean") {
    if (isDemoMode()) {
      setDemoTestMode(testMode);
      return NextResponse.json({ testMode });
    }
    const supabase = createAdminClient();
    const { data: rows, error: readError } = await supabase
      .from("restaurant_settings")
      .select("id")
      .limit(1);
    if (readError) {
      return NextResponse.json({ error: readError.message }, { status: 500 });
    }
    if (!rows?.length) {
      return NextResponse.json(
        { error: "No restaurant settings row found. Seed restaurant_settings first." },
        { status: 500 }
      );
    }
    const { error } = await supabase
      .from("restaurant_settings")
      .update({ test_mode: testMode })
      .eq("id", rows[0].id);
    if (error) {
      return NextResponse.json(
        {
          error:
            error.message.includes("test_mode")
              ? "Test mode column is missing. Run migration 018_test_mode.sql in Supabase, then try again."
              : error.message,
        },
        { status: 500 }
      );
    }
    return NextResponse.json({ testMode });
  }

  if (action === "dismiss_orders") {
    if (isDemoMode()) {
      dismissAllDemoOrders();
      return NextResponse.json({ success: true });
    }
    const supabase = createAdminClient();
    await supabase
      .from("orders")
      .update({ admin_dismissed: true })
      .eq("admin_dismissed", false);
    return NextResponse.json({ success: true });
  }

  if (action === "update_order" && orderId && status) {
    const orderStatus = status as OrderStatus;

    if (isDemoMode()) {
      const existing = getDemoOrder(orderId);
      if (!existing) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }
      if (orderStatus === "accepted" && (existing.status === "missed" || isPastAcceptWindow(existing))) {
        updateDemoOrderStatus(orderId, "missed", null, MISS_STATUS_REASON);
        return NextResponse.json(
          { error: "Order missed — not accepted within 4 minutes." },
          { status: 409 }
        );
      }

      const waitMinutes = getDemoWaitingTimeMinutes();
      let finalPickupTime = pickupTime;

      if (orderStatus === "accepted" && !finalPickupTime) {
        finalPickupTime = addMinutes(new Date(), waitMinutes).toISOString();
      }

      const updated = updateDemoOrderStatus(
        orderId,
        orderStatus,
        finalPickupTime,
        statusReason,
        requestedPrepMinutes != null ? Number(requestedPrepMinutes) : undefined
      );
      return NextResponse.json({ order: updated });
    }

    const supabase = createAdminClient();
    const { data: existingOrder } = await supabase
      .from("orders")
      .select("id, status, pickup_type, created_at")
      .eq("id", orderId)
      .single();

    if (!existingOrder) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (
      orderStatus === "accepted" &&
      (existingOrder.status === "missed" ||
        isPastAcceptWindow({
          status: existingOrder.status,
          pickup_type: existingOrder.pickup_type,
          created_at: existingOrder.created_at,
        }))
    ) {
      await supabase
        .from("orders")
        .update({
          status: "missed",
          status_reason: MISS_STATUS_REASON,
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId)
        .eq("status", "pending");
      return NextResponse.json(
        { error: "Order missed — not accepted within 4 minutes." },
        { status: 409 }
      );
    }

    const confirmedAt = new Date();
    const updates: Record<string, unknown> = {
      status: orderStatus,
      status_reason: statusReason || null,
    };

    if (orderStatus === "accepted") {
      updates.confirmed_at = confirmedAt.toISOString();
      let finalPickupTime = pickupTime;

      if (!finalPickupTime) {
        const { data: waitingRow } = await supabase
          .from("waiting_time")
          .select("minutes")
          .order("updated_at", { ascending: false })
          .limit(1)
          .single();

        const waitMinutes = waitingRow?.minutes ?? 15;
        finalPickupTime = addMinutes(confirmedAt, waitMinutes).toISOString();
      }

      updates.pickup_time = finalPickupTime;

      const prepMinutes =
        requestedPrepMinutes != null
          ? Number(requestedPrepMinutes)
          : Math.round(
              (new Date(finalPickupTime).getTime() - confirmedAt.getTime()) / 60000
            );
      if (existingOrder?.pickup_type === "asap" && prepMinutes >= 60) {
        updates.cancel_window_expires_at = addMinutes(confirmedAt, 2).toISOString();
      } else {
        updates.cancel_window_expires_at = null;
      }
    }

    const { data: updated, error } = await supabase
      .from("orders")
      .update(updates)
      .eq("id", orderId)
      .select("*, order_items(*), customer:customers(*)")
      .single();

    if (error) {
      return NextResponse.json({ error: "Failed to update order" }, { status: 500 });
    }

    return NextResponse.json({ order: updated });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
