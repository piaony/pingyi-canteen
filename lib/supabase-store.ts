import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Order, OrderStatus, Product, Settings } from './types';
import type { Store } from './store-types';

let client: SupabaseClient | null = null;

function sb(): SupabaseClient {
  if (!client) {
    client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

function toProduct(r: any): Product {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    price: Number(r.price),
    spec: r.spec ?? '',
    stock: Number(r.stock),
    active: !!r.active,
    sort: Number(r.sort ?? 0),
    emoji: r.emoji ?? '🍽️',
  };
}

function toOrder(r: any): Order {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    className: r.class_name,
    pickupPoint: r.pickup_point,
    phone: r.phone ?? '',
    note: r.note ?? '',
    total: Number(r.total),
    status: r.status,
    createdAt: r.created_at,
    items: (r.order_items ?? []).map((it: any) => ({
      productId: it.product_id,
      name: it.name,
      price: Number(it.price),
      qty: Number(it.qty),
      note: it.note ?? '',
    })),
  };
}

function toSettings(r: any): Settings {
  return {
    cutoff: r.cutoff,
    pickup: r.pickup,
    pickupPoints: Array.isArray(r.pickup_points) ? r.pickup_points : ['东门'],
    announcement: r.announcement ?? '',
    paused: !!r.paused,
    qrUrl: r.qr_url ?? '',
  };
}

export const supabaseStore: Store = {
  async getProducts(includeInactive = false) {
    let q = sb().from('products').select('*');
    if (!includeInactive) q = q.eq('active', true);
    const { data, error } = await q.order('sort', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map(toProduct);
  },

  async createOrder(input) {
    const { data, error } = await sb().rpc('create_order', {
      p_name: input.name,
      p_class: input.className,
      p_pickup: input.pickupPoint,
      p_phone: input.phone ?? '',
      p_note: input.note ?? '',
      p_items: input.items,
    });
    if (error) throw new Error(error.message);
    const id = data?.id;
    const { data: row, error: e2 } = await sb()
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', id)
      .single();
    if (e2) throw new Error(e2.message);
    return toOrder(row);
  },

  async findOrders(q) {
    const key = q.trim();
    if (!key) return [];
    const { data, error } = await sb()
      .from('orders')
      .select('*, order_items(*)')
      .or(`code.eq.${key},phone.eq.${key}`)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(toOrder);
  },

  async getAllOrders() {
    const { data, error } = await sb()
      .from('orders')
      .select('*, order_items(*)')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(toOrder);
  },

  async updateOrderStatus(id, status) {
    const { error } = await sb().rpc('update_order_status', { p_id: id, p_status: status });
    if (error) throw new Error(error.message);
    const { data, error: e2 } = await sb()
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', id)
      .single();
    if (e2) throw new Error(e2.message);
    return toOrder(data);
  },

  async getSettings() {
    const { data, error } = await sb().from('settings').select('*').eq('id', 1).single();
    if (error) throw new Error(error.message);
    return toSettings(data);
  },

  async saveSettings(s) {
    const { data, error } = await sb()
      .from('settings')
      .upsert({
        id: 1,
        cutoff: s.cutoff,
        pickup: s.pickup,
        pickup_points: s.pickupPoints,
        announcement: s.announcement,
        paused: s.paused,
        qr_url: s.qrUrl,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return toSettings(data);
  },

  async saveProduct(p) {
    const row = {
      id: p.id || `p-${Date.now().toString(36)}`,
      name: p.name,
      category: p.category,
      price: p.price,
      spec: p.spec ?? '',
      stock: p.stock,
      active: p.active,
      sort: p.sort,
      emoji: p.emoji ?? '🍽️',
    };
    const { data, error } = await sb().from('products').upsert(row).select('*').single();
    if (error) throw new Error(error.message);
    return toProduct(data);
  },

  async deleteProduct(id) {
    const { error } = await sb().from('products').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },
};
