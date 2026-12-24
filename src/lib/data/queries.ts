import { connection } from "next/server";
import {
  getMockMenuData,
  MOCK_SETTINGS,
  MOCK_WAITING_TIME,
} from "@/lib/data/menu-mock";
import {
  getDemoPauseUntil,
  getDemoSoldOutIds,
  getDemoSpecialClosedDates,
  getDemoTestMode,
  isDemoMode,
  listDemoOrdersByCustomerId,
} from "@/lib/data/demo-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { isOrderFromToday, normalizePhone } from "@/lib/utils";
import { isPastAcceptWindow, MISS_STATUS_REASON } from "@/lib/order-accept-window";
import type {
  MenuData,
  MenuItem,
  Order,
  RestaurantSettings,
  WaitingTime,
} from "@/types";

export function mapOrder(order: Record<string, unknown>): Order {
  const subtotal = Number(order.subtotal);
  const tax = Number(order.tax ?? 0);
  const savedTotal = Number(order.total ?? 0);
  return {
    ...(order as unknown as Order),
    subtotal,
    tax,
    total: savedTotal > 0 ? savedTotal : subtotal + tax,
    customer: Array.isArray(order.customer)
      ? (order.customer[0] as Order["customer"])
      : (order.customer as Order["customer"]),
    order_items: ((order.order_items as Record<string, unknown>[]) ?? []).map((item) => ({
      ...item,
      unit_price: Number(item.unit_price),
      line_total: Number(item.line_total),
    })) as Order["order_items"],
  };
}

export async function fetchMenuData(): Promise<MenuData> {
  if (!isSupabaseConfigured()) {
    return getMockMenuData();
  }

  await connection();
  const supabase = createAdminClient();

  const [
    { data: sections },
    { data: categories },
    { data: items },
    { data: featured },
    { data: options },
    { data: itemLabels },
    { data: itemOptions },
  ] = await Promise.all([
    supabase.from("menu_sections").select("*").order("sort_order"),
    supabase.from("categories").select("*").order("sort_order").order("name"),
    supabase.from("menu_items").select("*").eq("is_available", true).order("sort_order").order("name"),
    supabase.from("featured_items").select("*").order("sort_order"),
    supabase.from("menu_options").select("*").order("sort_order"),
    supabase.from("menu_item_labels").select("menu_item_id, labels(id, name, slug)"),
    supabase.from("menu_item_options").select("menu_item_id, menu_option_id"),
  ]);

  const optionMap = new Map(
    (options ?? []).map((o) => [o.id, { ...o, price_modifier: Number(o.price_modifier) }])
  );
  const sectionMap = new Map((sections ?? []).map((s) => [s.id, s]));
  const categoryMap = new Map((categories ?? []).map((c) => [c.id, c]));

  const labelsByItem = new Map<string, MenuItem["labels"]>();
  for (const row of itemLabels ?? []) {
    const label = row.labels as unknown as { id: string; name: string; slug: string };
    if (!label) continue;
    const existing = labelsByItem.get(row.menu_item_id) ?? [];
    existing.push(label);
    labelsByItem.set(row.menu_item_id, existing);
  }

  const optionsByItem = new Map<string, MenuItem["options"]>();
  for (const row of itemOptions ?? []) {
    const opt = optionMap.get(row.menu_option_id);
    if (!opt) continue;
    const existing = optionsByItem.get(row.menu_item_id) ?? [];
    existing.push(opt);
    optionsByItem.set(row.menu_item_id, existing);
  }

  const enrichedItems: MenuItem[] = (items ?? []).map((item) => {
    const category = categoryMap.get(item.category_id);
    const section = category ? sectionMap.get(category.section_id) : undefined;
    return {
      ...item,
      price: Number(item.price),
      category,
      section,
      labels: labelsByItem.get(item.id) ?? [],
      options: (optionsByItem.get(item.id) ?? []).sort((a, b) => a.sort_order - b.sort_order),
    };
  });

  const itemMap = new Map(enrichedItems.map((i) => [i.id, i]));

  return {
    sections: sections ?? [],
    categories: categories ?? [],
    items: enrichedItems,
    featured: (featured ?? []).map((f) => ({
      ...f,
      menu_item: itemMap.get(f.menu_item_id),
    })),
    options: (options ?? []).map((o) => ({ ...o, price_modifier: Number(o.price_modifier) })),
  };
}

export async function fetchRestaurantSettings(): Promise<RestaurantSettings> {
  if (!isSupabaseConfigured()) {
    return {
      ...MOCK_SETTINGS,
      pause_until: getDemoPauseUntil(),
      sold_out_item_ids: getDemoSoldOutIds(),
      special_closed_dates: getDemoSpecialClosedDates(),
      test_mode: getDemoTestMode(),
    };
  }

  const supabase = createAdminClient();
  const { data } = await supabase.from("restaurant_settings").select("*").limit(1).single();
  return data ?? MOCK_SETTINGS;
}

export async function fetchWaitingTime(): Promise<WaitingTime> {
  if (!isSupabaseConfigured()) return MOCK_WAITING_TIME;

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("waiting_time")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .single();

  return data ?? MOCK_WAITING_TIME;
}

async function expireOrderIfNeeded(order: Order): Promise<Order> {
  if (!isPastAcceptWindow(order)) return order;
  if (!isSupabaseConfigured()) return order;

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("orders")
    .update({
      status: "missed",
      status_reason: MISS_STATUS_REASON,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id)
    .eq("status", "pending")
    .select("*, order_items(*), customer:customers(*)")
    .maybeSingle();

  if (error || !data) {
    return {
      ...order,
      status: "missed",
      status_reason: MISS_STATUS_REASON,
    };
  }
  return mapOrder(data as Record<string, unknown>);
}

export async function fetchOrderById(id: string): Promise<Order | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("orders")
    .select("*, order_items(*), customer:customers(*)")
    .eq("id", id)
    .single();

  if (!data) return null;
  return expireOrderIfNeeded(mapOrder(data as Record<string, unknown>));
}

export async function fetchOrdersByPhone(phone: string): Promise<Order[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = createAdminClient();
  const normalized = normalizePhone(phone);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const { data: customers } = await supabase
    .from("customers")
    .select("id")
    .eq("phone", normalized);

  if (!customers?.length) return [];

  const customerIds = customers.map((c) => c.id);
  const { data } = await supabase
    .from("orders")
    .select("*, order_items(*), customer:customers(*)")
    .in("customer_id", customerIds)
    .gte("created_at", startOfToday.toISOString())
    .eq("admin_dismissed", false)
    .order("created_at", { ascending: false });

  const orders = (data ?? [])
    .map((order) => mapOrder(order as Record<string, unknown>))
    .filter((order) => isOrderFromToday(order.created_at));

  return Promise.all(orders.map((order) => expireOrderIfNeeded(order)));
}

export async function fetchCustomerOrders(customerId: string): Promise<Order[]> {
  if (isDemoMode() || !isSupabaseConfigured()) {
    return listDemoOrdersByCustomerId(customerId);
  }

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("orders")
    .select("*, order_items(*), customer:customers(*)")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(50);

  const orders = (data ?? []).map((order) => mapOrder(order as Record<string, unknown>));
  return Promise.all(orders.map((order) => expireOrderIfNeeded(order)));
}

export async function fetchAdminOrders(): Promise<Order[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("orders")
    .select("*, order_items(*), customer:customers(*)")
    .eq("admin_dismissed", false)
    .order("created_at", { ascending: false });

  const orders = (data ?? []).map((order) => mapOrder(order as Record<string, unknown>));

  const withExpiry = await Promise.all(
    orders.map(async (order) => {
      try {
        return await expireOrderIfNeeded(order);
      } catch {
        return order;
      }
    })
  );

  // Keep today's board plus any still-active orders so earlier cards do not vanish mid-shift.
  return withExpiry.filter((order) => {
    if (isOrderFromToday(order.created_at)) return true;
    return order.status === "pending" || order.status === "accepted";
  });
}

export async function fetchPendingOrders(): Promise<Order[]> {
  return fetchAdminOrders();
}
