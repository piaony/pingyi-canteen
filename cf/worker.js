// Cloudflare Pages Worker：静态资源 + /api 接口 + D1 存储
const JSON_H = { 'content-type': 'application/json; charset=utf-8' };
const enc = new TextEncoder();

function json(data, status = 200, extra = {}) { return new Response(JSON.stringify(data), { status, headers: { ...JSON_H, ...extra } }); }
function fail(message, status = 400) { return json({ error: message }, status); }
function rid(prefix) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
function bytesToHex(buf) { return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function hexToBytes(hex) { const a = new Uint8Array(hex.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16); return a; }
function b64url(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64url(s) { return decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))); }

function seedBase() {
  return {
    settings: {
      cutoff: '11:30', pickup: '12:10',
      pickupPoints: ['东门', '西门', '教学楼大厅', '宿舍楼下'],
      announcement: '今日 11:30 截单，12:10 东门取货。下单后凭订单号向团长付款。',
      paused: false, qrUrl: '', qrFileId: '', deliveryFee: 2,
      riderQuestions: ['你是否能保证按时送到？', '你熟悉的楼栋/班级是？'],
      pickupTimes: [
        { label: '早餐', time: '07:00' },
        { label: '午餐', time: '12:10' },
        { label: '晚餐', time: '18:00' },
        { label: '宵夜', time: '21:30' },
      ],
      categories: ['早餐', '午餐', '晚餐', '学习用具', '商品'],
    },
    merchants: [
      { id: 'm-tanghulu', name: '糖葫芦小摊', emoji: '🍡', desc: '现做糖葫芦', active: true, sort: 1 },
      { id: 'm-mala', name: '张姐麻辣烫', emoji: '🍜', desc: '麻辣烫 / 麻辣拌', active: true, sort: 2 },
      { id: 'm-tea', name: '奶茶铺', emoji: '🧋', desc: '现制奶茶', active: true, sort: 3 },
      { id: 'm-breakfast', name: '早餐铺', emoji: '🥟', desc: '包子豆浆手抓饼', active: true, sort: 4 },
      { id: 'm-snack', name: '小吃摊', emoji: '🍢', desc: '关东煮 / 烤肠', active: true, sort: 5 },
      { id: 'm-study', name: '校园文具', emoji: '📒', desc: '学习用品', active: true, sort: 6 },
    ],
    products: [
      { id: 'p-breakfast-1', name: '豆浆', category: '饮品', merchantId: 'm-breakfast', slots: ['早餐'], price: 2, spec: '1 杯', stock: 60, active: true, sort: 1, emoji: '🥛' },
      { id: 'p-breakfast-2', name: '包子', category: '主食', merchantId: 'm-breakfast', slots: ['早餐'], price: 3, spec: '1 个', stock: 80, active: true, sort: 2, emoji: '🥟' },
      { id: 'p-breakfast-3', name: '手抓饼', category: '主食', merchantId: 'm-breakfast', slots: ['早餐'], price: 6, spec: '1 份', stock: 40, active: true, sort: 3, emoji: '🥞' },
      { id: 'p-lunch-1', name: '经典麻辣烫', category: '麻辣烫', merchantId: 'm-mala', slots: ['午餐', '晚餐'], price: 12, spec: '小份', stock: 40, active: true, sort: 1, emoji: '🍜' },
      { id: 'p-lunch-2', name: '番茄麻辣烫', category: '麻辣烫', merchantId: 'm-mala', slots: ['午餐', '晚餐'], price: 13, spec: '小份', stock: 30, active: true, sort: 2, emoji: '🍲' },
      { id: 'p-lunch-3', name: '麻辣拌', category: '麻辣烫', merchantId: 'm-mala', slots: ['午餐', '晚餐'], price: 11, spec: '小份', stock: 30, active: true, sort: 3, emoji: '🥘' },
      { id: 'p-dinner-1', name: '关东煮', category: '小吃', merchantId: 'm-snack', slots: ['晚餐', '宵夜'], price: 8, spec: '1 份', stock: 30, active: true, sort: 1, emoji: '🍢' },
      { id: 'p-dinner-2', name: '烤肠', category: '小吃', merchantId: 'm-snack', slots: ['晚餐', '宵夜'], price: 3, spec: '1 根', stock: 80, active: true, sort: 2, emoji: '🌭' },
      { id: 'p-study-1', name: '中性笔', category: '文具', merchantId: 'm-study', slots: ['早餐', '午餐', '晚餐', '宵夜'], price: 2, spec: '1 支', stock: 100, active: true, sort: 1, emoji: '🖊️' },
      { id: 'p-study-2', name: '笔记本', category: '文具', merchantId: 'm-study', slots: ['早餐', '午餐', '晚餐', '宵夜'], price: 5, spec: '1 本', stock: 60, active: true, sort: 2, emoji: '📒' },
      { id: 'p-study-3', name: '修正带', category: '文具', merchantId: 'm-study', slots: ['早餐', '午餐', '晚餐', '宵夜'], price: 4, spec: '1 个', stock: 50, active: true, sort: 3, emoji: '🧽' },
      { id: 'p-tanghulu-1', name: '原味糖葫芦', category: '糖葫芦', merchantId: 'm-tanghulu', slots: ['早餐', '午餐', '晚餐', '宵夜'], price: 5, spec: '1 串', stock: 50, active: true, sort: 1, emoji: '🍡' },
      { id: 'p-tanghulu-2', name: '草莓糖葫芦', category: '糖葫芦', merchantId: 'm-tanghulu', slots: ['早餐', '午餐', '晚餐', '宵夜'], price: 8, spec: '1 串', stock: 30, active: true, sort: 2, emoji: '🍓' },
      { id: 'p-tanghulu-3', name: '山楂夹心糖葫芦', category: '糖葫芦', merchantId: 'm-tanghulu', slots: ['早餐', '午餐', '晚餐', '宵夜'], price: 6, spec: '1 串', stock: 30, active: true, sort: 3, emoji: '🍡' },
      { id: 'p-tea-1', name: '珍珠奶茶', category: '奶茶', merchantId: 'm-tea', slots: ['早餐', '午餐', '晚餐', '宵夜'], price: 8, spec: '中杯', stock: 60, active: true, sort: 1, emoji: '🧋' },
      { id: 'p-tea-2', name: '芋圆奶茶', category: '奶茶', merchantId: 'm-tea', slots: ['早餐', '午餐', '晚餐', '宵夜'], price: 10, spec: '中杯', stock: 40, active: true, sort: 2, emoji: '🧋' },
      { id: 'p-tea-3', name: '手打柠檬茶', category: '奶茶', merchantId: 'm-tea', slots: ['早餐', '午餐', '晚餐', '宵夜'], price: 7, spec: '中杯', stock: 50, active: true, sort: 3, emoji: '🍋' },
    ],
    orders: [], users: [], invites: [],
  };
}

async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: 12000, hash: 'SHA-256' }, key, 256);
  return bytesToHex(bits);
}
function randomSalt() { const a = new Uint8Array(16); crypto.getRandomValues(a); return bytesToHex(a); }
async function makeUser({ role, username, password, name, phone, className, status = 'active', answers = [] }) {
  const salt = randomSalt();
  return { id: rid('u'), role, username, salt, passwordHash: await hashPassword(password, salt), name: name || '', phone: phone || '', className: className || '', status, answers, earnings: 0, createdAt: new Date().toISOString() };
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return bytesToHex(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
async function signSession(payload, secret) { return b64url(JSON.stringify(payload)) + '.' + (await hmac(secret, b64url(JSON.stringify(payload)))); }
async function verifySession(token, secret) {
  const [p, sig] = (token || '').split('.');
  if (!p || !sig) return null;
  if ((await hmac(secret, p)) !== sig) return null;
  try { const data = JSON.parse(unb64url(p)); if (!data.exp || data.exp < Date.now()) return null; return data; } catch { return null; }
}
function sessionSecret(env) { return env.ADMIN_SECRET || 'pingyi-salt'; }
function cookieOf(request, name) { const m = (request.headers.get('cookie') || '').match(new RegExp(`${name}=([^;]+)`)); return m ? m[1] : ''; }

async function readDB(env) {
  const row = await env.DB.prepare('SELECT value FROM kv WHERE key = ?').bind('db').first();
  if (!row) {
    const db = seedBase();
    db.users.push(await makeUser({ role: 'director', username: 'piaopiaony', password: 'pyyznb666', name: '董事', status: 'active' }));
    await writeDB(env, db);
    return db;
  }
  const db = JSON.parse(row.value);
  db.users = db.users || []; db.invites = db.invites || [];
  db.settings = { ...seedBase().settings, ...db.settings };
  if (!Array.isArray(db.settings.pickupTimes) || db.settings.pickupTimes.length === 0) db.settings.pickupTimes = seedBase().settings.pickupTimes;
  if (!Array.isArray(db.settings.categories) || db.settings.categories.length === 0) db.settings.categories = seedBase().settings.categories;
  db.merchants = db.merchants || seedBase().merchants;
  const slotLabels = (db.settings.pickupTimes || []).map((t) => t.label);
  db.products = (db.products || []).map((pr) => ({ topCategory: '商品', merchantId: '', slots: slotLabels, ...pr }));
  if (!db.users.some((u) => u.role === 'director')) {
    db.users.push(await makeUser({ role: 'director', username: 'piaopiaony', password: 'pyyznb666', name: '董事', status: 'active' }));
    await writeDB(env, db);
  }
  return db;
}
async function writeDB(env, db) {
  await env.DB.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind('db', JSON.stringify(db)).run();
}
async function saveFile(env, dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) throw new Error('图片格式不正确');
  const m = dataUrl.match(/^data:(image\/(?:jpeg|png|webp|jpg));base64,(.+)$/s);
  if (!m) throw new Error('只支持 jpg/png/webp 图片');
  const b64 = m[2];
  if (b64.length > 2_000_000) throw new Error('图片太大，请压缩后再上传（不超过 1.5MB）');
  const id = rid('f');
  await env.DB.prepare('INSERT INTO files (id, mime, data) VALUES (?, ?, ?)').bind(id, m[1], b64).run();
  return id;
}
async function readFile(env, id) {
  const row = await env.DB.prepare('SELECT mime, data FROM files WHERE id = ?').bind(id).first();
  if (!row) return null;
  const bin = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
  return new Response(bin, { headers: { 'content-type': row.mime, 'cache-control': 'private, max-age=86400' } });
}

function nowHM() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  return `${parts.find((p) => p.type === 'hour')?.value ?? '00'}:${parts.find((p) => p.type === 'minute')?.value ?? '00'}`;
}
function todayCN() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date()); }
function tomorrowCN() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(Date.now() + 86400000)); }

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
      row.qty += it.qty; row.amount = Math.round((row.amount + it.price * it.qty) * 100) / 100;
      if (it.note) row.notes.push(it.note);
      map.set(it.productId, row);
    }
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty);
}
function orderStats(orders) {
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
  const head = ['订单号', '下单时间', '姓名', '班级', '取货点/地址', '电话', '商品', '数量', '单价', '小计', '商品备注', '付款方式', '实付', '找零', '配送', '预订', '订单备注', '订单总价', '状态'];
  const rows = [];
  for (const o of orders) for (const it of o.items) rows.push([
    o.code, new Date(o.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }),
    o.name, o.className, o.deliveryMethod === 'delivery' ? (o.deliveryAddress || '') : o.pickupPoint, o.phone,
    it.name, String(it.qty), String(it.price), String(it.price * it.qty), it.note ?? '',
    o.paymentMethod === 'cash' ? '现金' : '扫码', o.cashGiven ?? '', o.cashChange ?? '',
    o.deliveryMethod === 'delivery' ? `送货(¥${o.deliveryFee || 0})` : '自取', o.preorder ? `${o.pickupDate} ${o.pickupTime}` : '现在',
    o.note ?? '', String(o.total), o.status,
  ]);
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  return '\uFEFF' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}

async function authUser(request, env) {
  const s = await verifySession(cookieOf(request, 'py_session'), sessionSecret(env));
  if (!s) return null;
  const db = await readDB(env);
  const u = db.users.find((x) => x.id === s.uid);
  if (!u || u.status !== 'active') return null;
  return { user: u, db };
}
function publicUser(u) { return { id: u.id, role: u.role, username: u.username, name: u.name, status: u.status, phone: u.phone, className: u.className, earnings: u.earnings || 0 }; }

async function handleApi(request, env, url) {
  const p = url.pathname;
  const method = request.method;

  // ---- public ----
  if (p === '/api/merchants' && method === 'GET') {
    const db = await readDB(env);
    return json({ merchants: (db.merchants || []).filter((m) => m.active).sort((a, b) => (a.sort || 0) - (b.sort || 0)) });
  }
  if (p === '/api/products' && method === 'GET') {
    const db = await readDB(env);
    return json({ products: db.products.filter((x) => x.active).sort((a, b) => a.category.localeCompare(b.category, 'zh') || a.sort - b.sort) });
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
    if (!body.name?.trim()) throw new Error('请填写姓名');
    if (!body.className?.trim()) throw new Error('请填写班级');
    if (!body.pickupPoint?.trim()) throw new Error('请选择取货点');
    if (body.pickupPoint && !db.settings.pickupPoints.includes(body.pickupPoint)) throw new Error('取货点无效');
    const paymentMethod = body.paymentMethod === 'cash' ? 'cash' : 'scan';
    if (!body.proofId) throw new Error('必须上传付款凭证（带时间的截图），否则视为未付款');
    const file = await env.DB.prepare('SELECT id FROM files WHERE id = ?').bind(body.proofId).first();
    if (!file) throw new Error('付款凭证无效，请重新上传');
    const deliveryMethod = body.deliveryMethod === 'delivery' ? 'delivery' : 'pickup';
    const deliveryFee = deliveryMethod === 'delivery' ? Number(db.settings.deliveryFee) || 0 : 0;
    if (deliveryMethod === 'delivery' && !String(body.deliveryAddress || '').trim()) throw new Error('请填写送货地址（班级/座位）');
    let cashGiven = null, cashChange = null;
    const resolved = validateItems(db, body.items);
    const items = resolved.map((r) => ({ productId: r.product.id, name: r.product.name, price: r.product.price, qty: r.qty, note: r.note }));
    const goodsTotal = Math.round(items.reduce((s, it) => s + it.price * it.qty, 0) * 100) / 100;
    const total = Math.round((goodsTotal + deliveryFee) * 100) / 100;
    if (paymentMethod === 'cash') {
      cashGiven = Number(body.cashGiven); cashChange = Number(body.cashChange);
      if (!Number.isFinite(cashGiven) || cashGiven < 0) throw new Error('请填写给了多少钱');
      if (!Number.isFinite(cashChange) || cashChange < 0) throw new Error('请填写应找多少钱');
      if (Math.round((cashGiven - cashChange) * 100) / 100 !== total) throw new Error(`给的钱和找零对不上，订单合计 ¥${total}`);
    }
    const preorder = !!body.preorder;
    let pickupDate = '', pickupTime = '', pickupLabel = '';
    const slot = (db.settings.pickupTimes || []).find((x) => x.time === body.pickupTime);
    if (!slot) throw new Error('请选择取餐时间');
    pickupTime = slot.time; pickupLabel = slot.label;
    if (preorder) {
      pickupDate = String(body.pickupDate || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) throw new Error('请选择预订日期');
      if (pickupDate < todayCN() || (pickupDate === todayCN() && pickupTime <= nowHM())) throw new Error('预订时间必须在未来');
    } else {
      pickupDate = pickupTime > nowHM() ? todayCN() : tomorrowCN();
    }
    const order = {
      id: rid('o'), code: makeCode(db.orders),
      name: String(body.name).trim().slice(0, 20), className: String(body.className).trim().slice(0, 20),
      pickupPoint: body.pickupPoint, phone: String(body.phone || '').trim().slice(0, 20),
      note: String(body.note || '').trim().slice(0, 100),
      total, goodsTotal, status: 'pending_payment', createdAt: new Date().toISOString(), items,
      paymentMethod, cashGiven, cashChange, proofFileId: body.proofId, cashProofFileId: '',
      deliveryMethod, deliveryFee, deliveryAddress: String(body.deliveryAddress || '').trim().slice(0, 60),
      preorder, pickupDate, pickupTime, pickupLabel, riderId: '', completedAt: '',
    };
    for (const r of resolved) r.product.stock -= r.qty;
    db.orders.push(order);
    await writeDB(env, db);
    return json({ order }, 201);
  }
  if (p === '/api/upload' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const id = await saveFile(env, body.dataUrl);
    return json({ id, url: `/api/file?id=${id}` });
  }
  if (p === '/api/file' && method === 'GET') {
    const res = await readFile(env, url.searchParams.get('id') || '');
    return res || fail('文件不存在', 404);
  }

  // ---- auth ----
  if (p === '/api/auth/login' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const u = db.users.find((x) => x.username === String(body.username || '').trim());
    if (!u) return fail('账号或密码错误', 401);
    if ((await hashPassword(String(body.password || ''), u.salt)) !== u.passwordHash) return fail('账号或密码错误', 401);
    if (u.status === 'pending') return fail('账号待审核，请等待董事/团长通过', 403);
    if (u.status !== 'active') return fail('账号未通过审核', 403);
    const token = await signSession({ uid: u.id, exp: Date.now() + 7 * 86400000 }, sessionSecret(env));
    return json({ user: publicUser(u) }, 200, { 'set-cookie': `py_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800` });
  }
  if (p === '/api/auth/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'set-cookie': 'py_session=; Path=/; Max-Age=0' });
  }
  if (p === '/api/auth/me' && method === 'GET') {
    const a = await authUser(request, env);
    return json({ user: a ? publicUser(a.user) : null });
  }
  if (p === '/api/auth/register-leader' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const inv = db.invites.find((x) => x.token === String(body.token || '') && !x.used);
    if (!inv) return fail('邀请链接无效或已使用', 400);
    const username = String(body.username || '').trim();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return fail('用户名需为 3-20 位字母数字下划线', 400);
    if (db.users.some((u) => u.username === username)) return fail('用户名已存在', 400);
    if (String(body.password || '').length < 6) return fail('密码至少 6 位', 400);
    const u = await makeUser({ role: 'leader', username, password: String(body.password), name: String(body.name || '').trim(), phone: String(body.phone || '').trim(), status: 'pending' });
    db.users.push(u);
    inv.used = true; inv.usedBy = u.id;
    await writeDB(env, db);
    return json({ ok: true, message: '注册成功，等待董事审核' });
  }
  if (p === '/api/auth/register-rider' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const username = String(body.username || '').trim();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return fail('用户名需为 3-20 位字母数字下划线', 400);
    if (db.users.some((u) => u.username === username)) return fail('用户名已存在', 400);
    if (String(body.password || '').length < 6) return fail('密码至少 6 位', 400);
    const qs = db.settings.riderQuestions || [];
    const answers = Array.isArray(body.answers) ? body.answers.map((x) => String(x).slice(0, 200)) : [];
    if (qs.some((_, i) => !String(answers[i] || '').trim())) return fail('请回答全部问题', 400);
    const u = await makeUser({ role: 'rider', username, password: String(body.password), name: String(body.name || '').trim(), phone: String(body.phone || '').trim(), className: String(body.className || '').trim(), status: 'pending', answers });
    db.users.push(u);
    await writeDB(env, db);
    return json({ ok: true, message: '注册成功，等待审核' });
  }

  // ---- rider ----
  if (p === '/api/rider/data' && method === 'GET') {
    const a = await authUser(request, env);
    if (!a || a.user.role !== 'rider') return fail('请先登录送货员账号', 401);
    const orders = a.db.orders;
    const pending = orders.filter((o) => o.deliveryMethod === 'delivery' && ['paid', 'ready'].includes(o.status)).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const mine = orders.filter((o) => o.riderId === a.user.id && o.status === 'completed').sort((x, y) => (y.completedAt || '').localeCompare(x.completedAt || ''));
    return json({ user: publicUser(a.user), pending, mine });
  }
  if (p === '/api/rider/action' && method === 'POST') {
    const a = await authUser(request, env);
    if (!a || a.user.role !== 'rider') return fail('请先登录送货员账号', 401);
    const body = await request.json().catch(() => ({}));
    const order = a.db.orders.find((o) => o.id === body.orderId);
    if (!order) return fail('订单不存在', 404);
    if (order.deliveryMethod !== 'delivery') return fail('不是送货订单', 400);
    if (!['paid', 'ready'].includes(order.status)) return fail('订单状态不可配送', 400);
    order.status = 'completed';
    order.riderId = a.user.id;
    order.completedAt = new Date().toISOString();
    a.user.earnings = Math.round(((a.user.earnings || 0) + (order.deliveryFee || 0)) * 100) / 100;
    await writeDB(env, a.db);
    return json({ ok: true, order });
  }

  // ---- admin (leader/director) ----
  const a = await authUser(request, env);
  if (p.startsWith('/api/admin/') || p === '/api/invite') {
    if (!a || !['leader', 'director'].includes(a.user.role)) return fail('未登录或无权限', 401);
  }
  if (p === '/api/invite' && method === 'POST') {
    const inv = { token: rid('inv').replace(/[^a-z0-9-]/gi, ''), role: 'leader', createdBy: a.user.id, used: false, usedBy: '', createdAt: new Date().toISOString() };
    a.db.invites.push(inv);
    await writeDB(env, a.db);
    return json({ token: inv.token, url: `${url.origin}/register-leader/?token=${inv.token}` });
  }
  if (p === '/api/admin/data' && method === 'GET') {
    const db = a.db;
    return json({
      user: publicUser(a.user), merchants: db.merchants || [], products: db.products, orders: [...db.orders].sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
      settings: db.settings, summary: buildSummary(db.orders), stats: orderStats(db.orders), now: nowHM(),
      pendingLeaders: db.users.filter((u) => u.role === 'leader' && u.status === 'pending').map(publicUser),
      pendingRiders: db.users.filter((u) => u.role === 'rider' && u.status === 'pending').map((u) => ({ ...publicUser(u), answers: u.answers })),
      riders: db.users.filter((u) => u.role === 'rider' && u.status === 'active').map(publicUser),
      invites: db.invites.slice(-20).reverse(),
      isDirector: a.user.role === 'director',
    });
  }
  if (p === '/api/admin/export' && method === 'GET') {
    return new Response(toCSV(a.db.orders), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="orders.csv"' } });
  }
  if (p === '/api/admin/action' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = a.db;
    if (body.action === 'order-status') {
      const order = db.orders.find((o) => o.id === body.id);
      if (!order) throw new Error('订单不存在');
      if (!['pending_payment', 'paid', 'ready', 'completed', 'cancelled'].includes(body.status)) throw new Error('状态无效');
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
    if (body.action === 'order-cash-proof') {
      const order = db.orders.find((o) => o.id === body.id);
      if (!order) throw new Error('订单不存在');
      if (order.paymentMethod !== 'cash') throw new Error('只有现金订单需要团长收款凭证');
      if (!body.fileId) throw new Error('请先上传收款照片');
      const f = await env.DB.prepare('SELECT id FROM files WHERE id = ?').bind(body.fileId).first();
      if (!f) throw new Error('文件不存在');
      order.cashProofFileId = body.fileId;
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
        qrFileId: String(s.qrFileId || '').slice(0, 80),
        deliveryFee: Math.max(0, Number(s.deliveryFee) || 0),
        riderQuestions: (Array.isArray(s.riderQuestions) ? s.riderQuestions : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 10),
        pickupTimes: (Array.isArray(s.pickupTimes) ? s.pickupTimes : [])
          .map((x) => ({ label: String(x.label || '').trim().slice(0, 12), time: String(x.time || '') }))
          .filter((x) => x.label && /^\d{2}:\d{2}$/.test(x.time)).slice(0, 12),
        categories: (Array.isArray(s.categories) ? s.categories : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 20),
      };
      if (db.settings.pickupPoints.length === 0) db.settings.pickupPoints = ['东门'];
      if (db.settings.pickupTimes.length === 0) db.settings.pickupTimes = [{ label: '取货', time: '12:10' }];
      if (db.settings.categories.length === 0) db.settings.categories = ['商品'];
      await writeDB(env, db);
      return json({ settings: db.settings });
    }
    if (body.action === 'product-save') {
      const product = body.product || {};
      const clean = {
        id: product.id || `p-${Date.now().toString(36)}`,
        name: String(product.name || '').trim().slice(0, 30), category: String(product.category || '').trim().slice(0, 20),
        price: Math.max(0, Number(product.price) || 0), spec: String(product.spec || '').slice(0, 20),
        stock: Math.max(0, Math.floor(Number(product.stock) || 0)), active: !!product.active,
        sort: Math.floor(Number(product.sort) || 0), emoji: String(product.emoji || '🍽️').slice(0, 8),
        topCategory: String(product.topCategory || '').trim().slice(0, 20) || '商品',
        merchantId: String(product.merchantId || '').slice(0, 40),
        slots: Array.isArray(product.slots) ? product.slots.map((x) => String(x).slice(0, 12)).slice(0, 12) : [],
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
    if (body.action === 'merchant-save') {
      const m = body.merchant || {};
      const clean = {
        id: m.id || `m-${Date.now().toString(36)}`,
        name: String(m.name || '').trim().slice(0, 30),
        emoji: String(m.emoji || '🏪').slice(0, 8),
        desc: String(m.desc || '').slice(0, 60),
        active: !!m.active,
        sort: Math.floor(Number(m.sort) || 0),
      };
      if (!clean.name) throw new Error('商家名称必填');
      const idx = db.merchants.findIndex((x) => x.id === clean.id);
      if (idx >= 0) db.merchants[idx] = clean; else db.merchants.push(clean);
      await writeDB(env, db);
      return json({ merchant: clean });
    }
    if (body.action === 'merchant-delete') {
      db.merchants = db.merchants.filter((x) => x.id !== body.id);
      db.products = db.products.map((x) => (x.merchantId === body.id ? { ...x, merchantId: '' } : x));
      await writeDB(env, db);
      return json({ ok: true });
    }
    if (body.action === 'approve-user' || body.action === 'reject-user') {
      const u = db.users.find((x) => x.id === body.userId);
      if (!u) throw new Error('用户不存在');
      if (u.role === 'director') throw new Error('不能审核董事');
      if (u.role === 'leader' && a.user.role !== 'director') throw new Error('只有董事可以审核团长');
      if (u.role === 'rider' && !['leader', 'director'].includes(a.user.role)) throw new Error('无权限');
      u.status = body.action === 'approve-user' ? 'active' : 'rejected';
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
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try { return await handleApi(request, env, url); }
    catch (e) { return fail(e instanceof Error ? e.message : '服务器开小差了', 400); }
  },
};
