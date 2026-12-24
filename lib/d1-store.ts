import type { CreateOrderInput, DB, Order, OrderStatus, Product, Settings } from './types';
import { seedDB } from './seed';
import { isCutoffPassed } from './time';
import type { Store } from './store-types';

const ACCOUNT = () => process.env.CF_ACCOUNT_ID!;
const DB_ID = () => process.env.CF_D1_DATABASE_ID!;
const TOKEN = () => process.env.CF_API_TOKEN!;

async function d1(sql: string, params: unknown[] = []): Promise<any[]> {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT()}/d1/database/${DB_ID()}/query`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql, params }),
      cache: 'no-store',
    },
  );
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data?.errors?.[0]?.message || '数据库请求失败');
  }
  return data.result ?? [];
}

let queue: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function readDB(): Promise<DB> {
  const r = await d1('SELECT value FROM kv WHERE key = ?', ['db']);
  const rows = r[0]?.results ?? [];
  if (rows.length === 0) {
    const db = seedDB();
    await writeDB(db);
    return db;
  }
  return JSON.parse(rows[0].value) as DB;
}

async function writeDB(db: DB): Promise<void> {
  await d1(
    'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ['db', JSON.stringify(db)],
  );
}

function makeCode(orders: Order[]): string {
  for (let i = 0; i < 100; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!orders.some((o) => o.code === code)) return code;
  }
  throw new Error('生成订单号失败，请重试');
}

function validateItems(db: DB, items: CreateOrderInput['items']) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('购物车是空的');
  const merged = new Map<string, { qty: number; note?: string }>();
  for (const it of items) {
    const qty = Number(it.qty);
    if (!it.productId || !Number.isInteger(qty) || qty <= 0 || qty > 99) throw new Error('商品数量不合法');
    const product = db.products.find((p) => p.id === it.productId);
    if (!product) throw new Error('商品不存在或已下架');
    if (!product.active) throw new Error(`「${product.name}」已下架`);
    const prev = merged.get(it.productId);
    merged.set(it.productId, { qty: (prev?.qty ?? 0) + qty, note: it.note ?? prev?.note });
  }
  const resolved: { product: Product; qty: number; note?: string }[] = [];
  for (const [productId, v] of merged) {
    const product = db.products.find((p) => p.id === productId)!;
    if (v.qty > product.stock) throw new Error(`「${product.name}」库存不足，仅剩 ${product.stock} 份`);
    resolved.push({ product, qty: v.qty, note: v.note });
  }
  return resolved;
}

export const d1Store: Store = {
  async getProducts(includeInactive = false) {
    const db = await readDB();
    const list = includeInactive ? db.products : db.products.filter((p) => p.active);
    return [...list].sort((a, b) => a.category.localeCompare(b.category, 'zh') || a.sort - b.sort);
  },

  async createOrder(input) {
    return withLock(async () => {
      const db = await readDB();
      if (db.settings.paused) throw new Error('团长暂时关闭了下单，请稍后再试');
      if (isCutoffPassed(db.settings.cutoff)) throw new Error(`今日已截单（${db.settings.cutoff}），明天请早`);
      if (!input.name?.trim()) throw new Error('请填写姓名');
      if (!input.className?.trim()) throw new Error('请填写班级');
      if (!input.pickupPoint?.trim()) throw new Error('请选择取货点');
      if (input.pickupPoint && !db.settings.pickupPoints.includes(input.pickupPoint)) throw new Error('取货点无效');
      const resolved = validateItems(db, input.items);
      const items = resolved.map((r) => ({
        productId: r.product.id,
        name: r.product.name,
        price: r.product.price,
        qty: r.qty,
        note: r.note,
      }));
      const total = Math.round(items.reduce((s, it) => s + it.price * it.qty, 0) * 100) / 100;
      const order: Order = {
        id: `o-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        code: makeCode(db.orders),
        name: input.name.trim().slice(0, 20),
        className: input.className.trim().slice(0, 20),
        pickupPoint: input.pickupPoint,
        phone: (input.phone || '').trim().slice(0, 20),
        note: (input.note || '').trim().slice(0, 100),
        total,
        status: 'pending_payment',
        createdAt: new Date().toISOString(),
        items,
      };
      for (const r of resolved) r.product.stock -= r.qty;
      db.orders.push(order);
      await writeDB(db);
      return order;
    });
  },

  async findOrders(q) {
    const db = await readDB();
    const key = q.trim();
    if (!key) return [];
    return db.orders
      .filter((o) => o.code === key || (o.phone && o.phone === key))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getAllOrders() {
    const db = await readDB();
    return [...db.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async updateOrderStatus(id, status) {
    return withLock(async () => {
      const db = await readDB();
      const order = db.orders.find((o) => o.id === id);
      if (!order) throw new Error('订单不存在');
      const allowed: OrderStatus[] = ['pending_payment', 'paid', 'ready', 'completed', 'cancelled'];
      if (!allowed.includes(status)) throw new Error('状态无效');
      if (status === 'cancelled' && order.status !== 'cancelled') {
        for (const it of order.items) {
          const p = db.products.find((x) => x.id === it.productId);
          if (p) p.stock += it.qty;
        }
      }
      if (status !== 'cancelled' && order.status === 'cancelled') {
        for (const it of order.items) {
          const p = db.products.find((x) => x.id === it.productId);
          if (!p) throw new Error('商品已不存在');
          if (p.stock < it.qty) throw new Error(`「${p.name}」库存不足，无法恢复订单`);
        }
        for (const it of order.items) {
          const p = db.products.find((x) => x.id === it.productId)!;
          p.stock -= it.qty;
        }
      }
      order.status = status;
      await writeDB(db);
      return order;
    });
  },

  async getSettings() {
    return (await readDB()).settings;
  },

  async saveSettings(settings: Settings) {
    return withLock(async () => {
      const db = await readDB();
      const s = settings;
      db.settings = {
        cutoff: /^\d{2}:\d{2}$/.test(s.cutoff) ? s.cutoff : '11:30',
        pickup: /^\d{2}:\d{2}$/.test(s.pickup) ? s.pickup : '12:10',
        pickupPoints: (Array.isArray(s.pickupPoints) ? s.pickupPoints : [])
          .map((x) => String(x).trim())
          .filter(Boolean)
          .slice(0, 10),
        announcement: String(s.announcement || '').slice(0, 300),
        paused: !!s.paused,
        qrUrl: String(s.qrUrl || '').slice(0, 500),
      };
      if (db.settings.pickupPoints.length === 0) db.settings.pickupPoints = ['东门'];
      await writeDB(db);
      return db.settings;
    });
  },

  async saveProduct(product: Product) {
    return withLock(async () => {
      const db = await readDB();
      const clean: Product = {
        id: product.id || `p-${Date.now().toString(36)}`,
        name: String(product.name || '').trim().slice(0, 30),
        category: String(product.category || '').trim().slice(0, 20),
        price: Math.max(0, Number(product.price) || 0),
        spec: String(product.spec || '').slice(0, 20),
        stock: Math.max(0, Math.floor(Number(product.stock) || 0)),
        active: !!product.active,
        sort: Math.floor(Number(product.sort) || 0),
        emoji: String(product.emoji || '🍽️').slice(0, 8),
      };
      if (!clean.name || !clean.category) throw new Error('商品名称和分类必填');
      const idx = db.products.findIndex((p) => p.id === clean.id);
      if (idx >= 0) db.products[idx] = clean;
      else db.products.push(clean);
      await writeDB(db);
      return clean;
    });
  },

  async deleteProduct(id: string) {
    return withLock(async () => {
      const db = await readDB();
      db.products = db.products.filter((p) => p.id !== id);
      await writeDB(db);
    });
  },
};
