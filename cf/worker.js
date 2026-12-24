// Cloudflare Pages Worker：静态资源 + /api 接口 + D1 存储
const STATUSES = ['pending_payment', 'paid', 'ready', 'completed', 'cancelled'];
const JSON_H = { 'content-type': 'application/json; charset=utf-8' };

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_H, ...extra } });
}
function fail(message, status = 400) {
  return json({ error: message }, status);
}
function seed() {
  return {
    settings: {
      cutoff: '11:30', pickup: '12:10',
      pickupPoints: ['东门', '西门', '教学楼大厅', '宿舍楼下'],
      announcement: '今日 11:30 截单，12:10 东门取货。下单后凭订单号向团长付款。',
      paused: false, qrUrl: '',
    },
    products: [
      { id: 'p-tanghulu-1', name: '原味糖葫芦', category: '糖葫芦', price: 5, spec: '1 串', stock: 50, active: true, sort: 1, emoji: '🍡' },
      { id: 'p-tanghulu-2', name: '草莓糖葫芦', category: '糖葫芦', price: 8, spec: '1 串', stock: 30, active: true, sort: 2, emoji: '🍓' },
      { id: 'p-tanghulu-3', name: '山楂夹心糖葫芦', category: '糖葫芦', price: 6, spec: '1 串', stock: 30, active: true, sort: 3, emoji: '🍡' },
      { id: 'p-mala-1', name: '经典麻辣烫', category: '麻辣烫', price: 12, spec: '小份', stock: 40, active: true, sort: 1, emoji: '🍜' },
      { id: 'p-mala-2', name: '番茄麻辣烫', category: '麻辣烫', price: 13, spec: '小份', stock: 30, active: true, sort: 2, emoji: '🍲' },
      { id: 'p-mala-3', name: '麻辣拌', category: '麻辣烫', price: 11, spec: '小份', stock: 30, active: true, sort: 3, emoji: '🥘' },
      { id: 'p-tea-1', name: '珍珠奶茶', category: '奶茶', price: 8, spec: '中杯', stock: 60, active: true, sort: 1, emoji: '🧋' },
      { id: 'p-tea-2', name: '芋圆奶茶', category: '奶茶', price: 10, spec: '中杯', stock: 40, active: true, sort: 2, emoji: '🧋' },
      { id: 'p-tea-3', name: '手打柠檬茶', category: '奶茶', price: 7, spec: '中杯', stock: 50, active: true, sort: 3, emoji: '🍋' },
      { id: 'p-snack-1', name: '烤肠', category: '小吃', price: 3, spec: '1 根', stock: 80, active: true, sort: 1, emoji: '🌭' },
      { id: 'p-snack-2', name: '手抓饼', category: '小吃', price: 6, spec: '1 份', stock: 40, active: true, sort: 2, emoji: '🥞' },
      { id: 'p-snack-3', name: '关东煮', category: '小吃', price: 8, spec: '1 份', stock: 30, active: true, sort: 3, emoji: '🍢' },
    ],
    orders: [],
  };
}

function nowHM() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readDB(env) {
  const row = await env.DB.prepare('SELECT value FROM kv WHERE key = ?').bind('db').first();
  if (!row) {
    const db = seed();
    await writeDB(env, db);
    return db;
  }
  return JSON.parse(row.value);
}
async function writeDB(env, db) {
  await env.DB.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind('db', JSON.stringify(db)).run();
}

function makeCode(orders) {
  for (let i = 0; i < 100; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!orders.some((o) => o.code === code)) return code;
  }
  throw new Error('生成订单号失败，请重试');
}

function validateItems(db, items) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('购物车是空的');
  const merged = new Map();
  for (const it of items) {
    const qty = Number(it.qty);
    if (!it.productId || !Number.isInteger(qty) || qty <= 0 || qty > 99) throw new Error('商品数量不合法');
    const product = db.products.find((p) => p.id === it.productId);
    if (!product) throw new Error('商品不存在或已下架');
    if (!product.active) throw new Error(`「${product.name}」已下架`);
    const prev = merged.get(it.productId);
    merged.set(it.productId, { qty: (prev?.qty ?? 0) + qty, note: it.note ?? prev?.note });
  }
  const resolved = [];
  for (const [productId, v] of merged) {
    const product = db.products.find((p) => p.id === productId);
    if (v.qty > product.stock) throw new Error(`「${product.name}」库存不足，仅剩 ${product.stock} 份`);
    resolved.push({ product, qty: v.qty, note: v.note });
  }
  return resolved;
}

function buildSummary(orders) {
  const map = new Map();
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    for (const it of o.items) {
      const row = map.get(it.productId) ?? { productId: it.productId, name: it.name, qty: 0, amount: 0, notes: [] };
      row.qty += it.qty;
      row.amount = Math.round((row.amount + it.price * it.qty) * 100) / 100;
      if (it.note) row.notes.push(it.note);
      map.set(it.productId, row);
    }
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty);
}
function stats(orders) {
  const active = orders.filter((o) => o.status !== 'cancelled');
  return {
    total: active.length,
    pending: active.filter((o) => o.status === 'pending_payment').length,
    paid: active.filter((o) => o.status === 'paid').length,
    ready: active.filter((o) => o.status === 'ready').length,
    completed: active.filter((o) => o.status === 'completed').length,
    revenue: Math.round(active.reduce((s, o) => s + o.total, 0) * 100) / 100,
  };
}
function toCSV(orders) {
  const head = ['订单号', '下单时间', '姓名', '班级', '取货点', '电话', '商品', '数量', '单价', '小计', '商品备注', '订单备注', '订单总价', '状态'];
  const rows = [];
  for (const o of orders) {
    for (const it of o.items) {
      rows.push([
        o.code,
        new Date(o.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }),
        o.name, o.className, o.pickupPoint, o.phone, it.name,
        String(it.qty), String(it.price), String(it.price * it.qty),
        it.note ?? '', o.note ?? '', String(o.total), o.status,
      ]);
    }
  }
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  return '\uFEFF' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}

async function handleApi(request, env, url) {
  const p = url.pathname;
  const method = request.method;

  if (p === '/api/products' && method === 'GET') {
    const db = await readDB(env);
    const list = db.products.filter((x) => x.active).sort((a, b) => a.category.localeCompare(b.category, 'zh') || a.sort - b.sort);
    return json({ products: list });
  }
  if (p === '/api/settings' && method === 'GET') {
    const db = await readDB(env);
    return json({ settings: db.settings, now: nowHM() });
  }
  if (p === '/api/orders' && method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim();
    const db = await readDB(env);
    const orders = q ? db.orders.filter((o) => o.code === q || (o.phone && o.phone === q)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [];
    return json({ orders, settings: db.settings });
  }
  if (p === '/api/orders' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    if (db.settings.paused) throw new Error('团长暂时关闭了下单，请稍后再试');
    if (nowHM() > db.settings.cutoff) throw new Error(`今日已截单（${db.settings.cutoff}），明天请早`);
    if (!body.name?.trim()) throw new Error('请填写姓名');
    if (!body.className?.trim()) throw new Error('请填写班级');
    if (!body.pickupPoint?.trim()) throw new Error('请选择取货点');
    if (body.pickupPoint && !db.settings.pickupPoints.includes(body.pickupPoint)) throw new Error('取货点无效');
    const resolved = validateItems(db, body.items);
    const items = resolved.map((r) => ({ productId: r.product.id, name: r.product.name, price: r.product.price, qty: r.qty, note: r.note }));
    const total = Math.round(items.reduce((s, it) => s + it.price * it.qty, 0) * 100) / 100;
    const order = {
      id: `o-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      code: makeCode(db.orders),
      name: String(body.name).trim().slice(0, 20),
      className: String(body.className).trim().slice(0, 20),
      pickupPoint: body.pickupPoint,
      phone: String(body.phone || '').trim().slice(0, 20),
      note: String(body.note || '').trim().slice(0, 100),
      total, status: 'pending_payment', createdAt: new Date().toISOString(), items,
    };
    for (const r of resolved) r.product.stock -= r.qty;
    db.orders.push(order);
    await writeDB(env, db);
    return json({ order }, 201);
  }

  // admin auth
  const token = await sha256Hex(`${env.ADMIN_PASSWORD || 'admin123'}:${env.ADMIN_SECRET || 'pingyi-salt'}`);
  const cookie = request.headers.get('cookie') || '';
  const isAdmin = (cookie.match(/py_admin=([^;]+)/) || [])[1] === token;

  if (p === '/api/admin/login' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (body.password !== (env.ADMIN_PASSWORD || 'admin123')) return fail('口令不正确', 401);
    return json({ ok: true }, 200, { 'set-cookie': `py_admin=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800` });
  }
  if (p === '/api/admin/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'set-cookie': 'py_admin=; Path=/; Max-Age=0' });
  }
  if (p.startsWith('/api/admin/') && !isAdmin) return fail('未登录', 401);

  if (p === '/api/admin/data' && method === 'GET') {
    const db = await readDB(env);
    return json({ products: db.products, orders: [...db.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), settings: db.settings, summary: buildSummary(db.orders), stats: stats(db.orders), now: nowHM() });
  }
  if (p === '/api/admin/export' && method === 'GET') {
    const db = await readDB(env);
    return new Response(toCSV(db.orders), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="orders.csv"' } });
  }
  if (p === '/api/admin/action' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    if (body.action === 'order-status') {
      const order = db.orders.find((o) => o.id === body.id);
      if (!order) throw new Error('订单不存在');
      if (!STATUSES.includes(body.status)) throw new Error('状态无效');
      if (body.status === 'cancelled' && order.status !== 'cancelled') {
        for (const it of order.items) { const pr = db.products.find((x) => x.id === it.productId); if (pr) pr.stock += it.qty; }
      }
      if (body.status !== 'cancelled' && order.status === 'cancelled') {
        for (const it of order.items) { const pr = db.products.find((x) => x.id === it.productId); if (!pr) throw new Error('商品已不存在'); if (pr.stock < it.qty) throw new Error(`「${pr.name}」库存不足，无法恢复订单`); }
        for (const it of order.items) { const pr = db.products.find((x) => x.id === it.productId); pr.stock -= it.qty; }
      }
      order.status = body.status;
      await writeDB(env, db);
      return json({ order });
    }
    if (body.action === 'settings') {
      const s = body.settings || {};
      db.settings = {
        cutoff: /^\d{2}:\d{2}$/.test(s.cutoff) ? s.cutoff : '11:30',
        pickup: /^\d{2}:\d{2}$/.test(s.pickup) ? s.pickup : '12:10',
        pickupPoints: (Array.isArray(s.pickupPoints) ? s.pickupPoints : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 10),
        announcement: String(s.announcement || '').slice(0, 300),
        paused: !!s.paused,
        qrUrl: String(s.qrUrl || '').slice(0, 500),
      };
      if (db.settings.pickupPoints.length === 0) db.settings.pickupPoints = ['东门'];
      await writeDB(env, db);
      return json({ settings: db.settings });
    }
    if (body.action === 'product-save') {
      const product = body.product || {};
      const clean = {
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
      const idx = db.products.findIndex((x) => x.id === clean.id);
      if (idx >= 0) db.products[idx] = clean; else db.products.push(clean);
      await writeDB(env, db);
      return json({ product: clean });
    }
    if (body.action === 'product-delete') {
      db.products = db.products.filter((x) => x.id !== body.id);
      await writeDB(env, db);
      return json({ ok: true });
    }
    return fail('未知操作');
  }
  return fail('接口不存在', 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }
    try {
      return await handleApi(request, env, url);
    } catch (e) {
      return fail(e instanceof Error ? e.message : '服务器开小差了', 400);
    }
  },
};
