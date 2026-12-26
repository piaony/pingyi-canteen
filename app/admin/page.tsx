'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Merchant, Order, OrderStatus, Product, ServiceModule, Settings } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/types';
import type { SummaryRow } from '@/lib/summary';
import { uploadImage } from '@/lib/upload';
import { parseCSV, parseXlsx, rowsToMenu } from '@/lib/importExcel';

interface UserInfo { id: string; username: string; name: string; status: string; phone?: string; className?: string; answers?: string[]; }
interface InviteInfo { token: string; used: boolean; createdAt: string; }
interface LogInfo { time: string; user: string; role: string; action: string; detail: string; }
interface Submission { id: string; type: string; name: string; contact: string; content: string; status: string; createdAt: string; }
interface AdminData {
  user: { id: string; role: string; username: string; name: string };
  products: Product[];
  merchants: Merchant[];
  services: ServiceModule[];
  orders: Order[];
  settings: Settings;
  summary: SummaryRow[];
  stats: { total: number; pending: number; paid: number; ready: number; completed: number; revenue: number };
  now: string;
  pendingLeaders: UserInfo[];
  pendingRiders: UserInfo[];
  riders: UserInfo[];
  invites: InviteInfo[];
  logs: LogInfo[];
  submissions: Submission[];
  isDirector: boolean;
}
type Tab = 'home' | 'orders' | 'products' | 'more';
type Sub = 'merchants' | 'services' | 'submissions' | 'settings' | 'audit' | 'invite' | 'logs' | null;

async function api(url: string, init?: RequestInit, retries = 2): Promise<Response> {
  let last: unknown;
  for (let i = 0; i <= retries; i++) {
    try { return await fetch(url, init); }
    catch (e) { last = e; await new Promise((r) => setTimeout(r, 600)); }
  }
  throw last;
}
function dateCN(iso: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(iso));
}
function todayCN() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());
}
function parsePickupTimes(text: string) {
  const list: { label: string; time: string }[] = [];
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(/^(.+?)\s*(\d{1,2}:\d{2})$/);
    if (!m) return null;
    const [h, mi] = m[2].split(':');
    list.push({ label: m[1].trim(), time: `${h.padStart(2, '0')}:${mi}` });
  }
  return list;
}
function OptionEditor({ p, onChange }: { p: Product; onChange: (o: Product['options']) => void }) {
  const o = p.options?.[0];
  if (!o) {
    return (
      <button type="button" className="btn small ghost" onClick={() => onChange([{ name: '份量', choices: [{ label: '小份', price: p.price }, { label: '大份', price: p.price }] }])}>
        ＋ 添加规格选项
      </button>
    );
  }
  return (
    <div>
      <div className="row2">
        <div className="field"><label>规格名</label><input value={o.name} onChange={(e) => onChange([{ ...o, name: e.target.value }])} /></div>
        <div className="field" style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button type="button" className="btn small danger" onClick={() => onChange([])}>删除规格</button>
        </div>
      </div>
      {o.choices.map((c, i) => (
        <div className="row2" key={i} style={{ marginBottom: 6 }}>
          <input value={c.label} placeholder="选项名" onChange={(e) => onChange([{ ...o, choices: o.choices.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) }])} />
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="number" step="0.5" value={c.price} placeholder="价格" onChange={(e) => onChange([{ ...o, choices: o.choices.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)) }])} />
            <button type="button" className="btn small danger" onClick={() => onChange([{ ...o, choices: o.choices.filter((_, j) => j !== i) }])}>×</button>
          </div>
        </div>
      ))}
      <button type="button" className="btn small ghost" onClick={() => onChange([{ ...o, choices: [...o.choices, { label: '', price: p.price }] }])}>＋ 加选项</button>
    </div>
  );
}

function notify(title: string, body: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try { new Notification(title, { body, icon: '/icon-192.png', tag: title }); } catch {}
}
function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    ctx.resume?.();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = 880; g.gain.value = 0.06;
    o.start();
    setTimeout(() => { o.stop(); ctx.close(); }, 200);
  } catch {}
}

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [sub, setSub] = useState<Sub>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [productsDraft, setProductsDraft] = useState<Product[]>([]);
  const [merchantsDraft, setMerchantsDraft] = useState<Merchant[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<Settings | null>(null);
  const [pickupText, setPickupText] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<{ url: string; title: string } | null>(null);
  const [editing, setEditing] = useState<{ product: Product; isNew: boolean } | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productMerchant, setProductMerchant] = useState('all');
  const [importOpen, setImportOpen] = useState(false);
  const [importReplace, setImportReplace] = useState(true);
  const [orderStatus, setOrderStatus] = useState('all');
  const [orderMerchant, setOrderMerchant] = useState('all');
  const [orderDate, setOrderDate] = useState('');
  const [orderQuery, setOrderQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [expandedOrder, setExpandedOrder] = useState('');
  const [selectedOrders, setSelectedOrders] = useState<Record<string, boolean>>({});
  const [selectedProducts, setSelectedProducts] = useState<Record<string, boolean>>({});
  const [notifyOn, setNotifyOn] = useState(false);
  const [servicesDraft, setServicesDraft] = useState<ServiceModule[]>([]);
  const [editingService, setEditingService] = useState<ServiceModule | null>(null);

  async function load(opts?: { keepDrafts?: boolean }) {
    const res = await api('/api/admin/data', { cache: 'no-store' });
    if (res.status === 401) { setAuthed(false); return; }
    const d = await res.json();
    if (!res.ok) { setError(d.error || '加载失败'); setAuthed(true); return; }
    setData(d);
    if (!opts?.keepDrafts) {
      setProductsDraft(d.products);
      setMerchantsDraft(d.merchants ?? []);
      setServicesDraft(d.services ?? []);
      setSettingsDraft(d.settings);
      setPickupText((d.settings.pickupTimes ?? []).map((t: { label: string; time: string }) => `${t.label} ${t.time}`).join('\n'));
    }
    setAuthed(true);
  }

  useEffect(() => {
    try {
      const t = sessionStorage.getItem('py_admin_tab') as Tab | null;
      if (t && ['home', 'orders', 'products', 'more'].includes(t)) setTab(t);
      const of = sessionStorage.getItem('py_admin_order_filter');
      if (of) { const f = JSON.parse(of); setOrderStatus(f.status || 'all'); setOrderMerchant(f.merchant || 'all'); setOrderDate(f.date || ''); setOrderQuery(f.q || ''); }
    } catch {}
    load().catch(() => setError('网络异常，请稍后重试'));
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem('py_admin_tab', tab); } catch {}
  }, [tab]);
  useEffect(() => {
    try { sessionStorage.setItem('py_admin_order_filter', JSON.stringify({ status: orderStatus, merchant: orderMerchant, date: orderDate, q: orderQuery })); } catch {}
  }, [orderStatus, orderMerchant, orderDate, orderQuery]);

  useEffect(() => {
    if (!authed || !data || tab !== 'orders' || editing) return;
    const t = setInterval(() => { if (!busy) load({ keepDrafts: true }).catch(() => {}); }, 30000);
    return () => clearInterval(t);
  }, [authed, data, tab, busy, editing]);

  useEffect(() => {
    const prevTitle = document.title;
    const link = (document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null) || (() => { const l = document.createElement('link'); l.rel = 'manifest'; document.head.appendChild(l); return l; })();
    const prevHref = link.getAttribute('href');
    link.setAttribute('href', '/admin-manifest.webmanifest');
    document.title = '管理端 · 校园美食站';
    return () => { if (prevHref) link.setAttribute('href', prevHref); document.title = prevTitle; };
  }, []);

  useEffect(() => { setNotifyOn(typeof Notification !== 'undefined' && Notification.permission === 'granted'); }, []);

  useEffect(() => {
    if (!authed || !data) return;
    let last: { orderCount: number; pendingLeaders: number; pendingRiders: number; pendingSubmissions: number } | null = null;
    try { last = JSON.parse(localStorage.getItem('py_notify_state') || 'null'); } catch {}
    const check = async () => {
      try {
        const res = await fetch('/api/admin/notify', { cache: 'no-store' });
        if (!res.ok) return;
        const n = await res.json();
        if (last) {
          if (n.orderCount > last.orderCount) {
            notify('🔔 新订单', n.latestOrder ? `${n.latestOrder.code} ${n.latestOrder.name} ¥${n.latestOrder.total}` : '有新订单');
            beep();
          }
          if (n.pendingLeaders > last.pendingLeaders) { notify('团长申请', '有新的团长注册申请待审核'); beep(); }
          if (n.pendingRiders > last.pendingRiders) { notify('送货员申请', '有新的送货员注册申请待审核'); beep(); }
          if (n.pendingSubmissions > last.pendingSubmissions) { notify('新投稿', '有新的学生投稿或商家入驻'); beep(); }
        }
        last = { orderCount: n.orderCount, pendingLeaders: n.pendingLeaders, pendingRiders: n.pendingRiders, pendingSubmissions: n.pendingSubmissions };
        localStorage.setItem('py_notify_state', JSON.stringify(last));
      } catch {}
    };
    check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, [authed, data]);

  async function enableNotify() {
    if (typeof Notification === 'undefined') { setError('当前浏览器不支持系统通知'); return; }
    const p = await Notification.requestPermission();
    setNotifyOn(p === 'granted');
    if (p === 'granted') {
      notify('通知已开启', '有新订单或申请时会提醒你');
      setMsg('通知已开启');
      setTimeout(() => setMsg(''), 1800);
    } else {
      setError('未授予通知权限，可在浏览器设置里开启');
    }
  }

  async function login() {
    setLoginError('');
    const res = await api('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) }).catch(() => null);
    if (!res) { setLoginError('网络异常，请重试'); return; }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setLoginError(d.error || '登录失败'); return; }
    if (!['leader', 'director'].includes(d.user?.role)) { setLoginError('该账号不是团长或董事'); return; }
    setPassword('');
    await load();
  }
  async function logout() { await fetch('/api/auth/logout', { method: 'POST' }); setAuthed(false); setData(null); }

  async function action(payload: Record<string, unknown>, okMsg = '已保存'): Promise<boolean> {
    setBusy(true); setError(''); setMsg('');
    try {
      const res = await api('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || '操作失败');
      setMsg(okMsg);
      await load();
      setTimeout(() => setMsg(''), 2200);
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : '操作失败'); return false; }
    finally { setBusy(false); }
  }
  async function saveSettings(partial: Partial<Settings>, okMsg = '已保存') { return action({ action: 'settings', settings: partial }, okMsg); }

  function setStatus(id: string, status: OrderStatus) {
    if (status === 'cancelled' && !window.confirm('确定取消这个订单吗？库存会自动恢复。')) return;
    action({ action: 'order-status', id, status });
  }
  async function batchOrderStatus(status: OrderStatus) {
    const ids = Object.keys(selectedOrders).filter((k) => selectedOrders[k]);
    if (ids.length === 0) return setError('请先勾选订单');
    if (status === 'cancelled' && !window.confirm(`确定取消 ${ids.length} 个订单吗？`)) return;
    setBusy(true); setError('');
    try {
      for (const id of ids) {
        const res = await api('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'order-status', id, status }) });
        if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || '批量操作失败'); }
      }
      setSelectedOrders({}); setMsg('批量操作完成'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : '批量操作失败'); }
    finally { setBusy(false); }
  }

  async function uploadQr(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f || !settingsDraft) return;
    setUploading(true); setError('');
    try { const id = await uploadImage(f); await saveSettings({ qrFileId: id }, '收款码已保存'); }
    catch (err) { setError(err instanceof Error ? err.message : '上传失败'); }
    finally { setUploading(false); }
  }
  async function uploadAnnouncementImage(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setUploading(true); setError('');
    try { const id = await uploadImage(f); await saveSettings({ announcementImage: id }, '公告图片已保存'); }
    catch (err) { setError(err instanceof Error ? err.message : '上传失败'); }
    finally { setUploading(false); }
  }
  async function uploadCashProof(orderId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setUploading(true); setError('');
    try { const id = await uploadImage(f); await action({ action: 'order-cash-proof', id: orderId, fileId: id }, '收款凭证已保存'); }
    catch (err) { setError(err instanceof Error ? err.message : '上传失败'); }
    finally { setUploading(false); }
  }
  async function uploadProductImage(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f || !editing) return;
    setUploading(true); setError('');
    try { const id = await uploadImage(f); setEditing({ ...editing, product: { ...editing.product, image: id } }); setMsg('图片已上传，记得点保存商品'); }
    catch (err) { setError(err instanceof Error ? err.message : '上传失败'); }
    finally { setUploading(false); }
  }
  async function createInvite() {
    setBusy(true); setError('');
    try {
      const res = await api('/api/invite', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || '生成失败');
      setInviteUrl(d.url); await load();
    } catch (e) { setError(e instanceof Error ? e.message : '生成失败'); }
    finally { setBusy(false); }
  }
  async function resetPassword(userId: string, uname: string) {
    if (!data?.isDirector) return;
    const np = window.prompt(`给 ${uname} 设置新密码（至少 8 位，含字母和数字）`);
    if (!np) return;
    action({ action: 'reset-password', userId, newPassword: np }, '密码已重置');
  }
  function downloadBackup() { window.open('/api/admin/backup', '_blank'); }
  async function importBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    if (!window.confirm('导入备份会覆盖当前商品、订单和设置，确定继续吗？')) return;
    const text = await f.text();
    try {
      const parsed = JSON.parse(text);
      const backup = parsed.backup ?? parsed;
      await action({ action: 'restore', data: backup }, '备份已恢复');
    } catch { setError('备份文件不是有效的 JSON'); }
  }
  async function importMenuFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setUploading(true); setError('');
    try {
      const rows = /\.csv$/i.test(f.name) ? parseCSV(await f.text()) : await parseXlsx(f);
      const slotLabels = (settingsDraft?.pickupTimes ?? []).map((t) => t.label);
      const menu = rowsToMenu(rows, slotLabels);
      if (menu.products.length === 0) throw new Error('没有解析到商品，请检查表格格式');
      if (!window.confirm(`解析到 ${menu.merchants.length} 个商家、${menu.products.length} 个商品，${importReplace ? '将清空现有商品和商家后导入' : '将追加/覆盖同 id 商品'}。继续吗？`)) return;
      await action({ action: 'import-products', ...menu, replace: importReplace }, `已导入 ${menu.products.length} 个商品`);
    } catch (err) { setError(err instanceof Error ? err.message : '导入失败'); }
    finally { setUploading(false); }
  }

  async function moveService(idx: number, dir: number) {
    const j = idx + dir;
    if (j < 0 || j >= servicesDraft.length) return;
    const list = [...servicesDraft];
    [list[idx], list[j]] = [list[j], list[idx]];
    const next = list.map((sv, i) => ({ ...sv, sort: i + 1 }));
    setServicesDraft(next);
    setBusy(true); setError('');
    try {
      for (const sv of next) {
        const r = await api('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'service-save', service: sv }) });
        if (!r.ok) throw new Error('排序保存失败');
      }
      setMsg('排序已更新'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : '操作失败'); }
    finally { setBusy(false); }
  }

  function openEditor(p: Product, isNew = false) { setEditing({ product: { ...p, options: p.options ? JSON.parse(JSON.stringify(p.options)) : undefined, flavors: p.flavors ? [...p.flavors] : undefined }, isNew }); }
  function updateEditing(patch: Partial<Product>) { if (editing) setEditing({ ...editing, product: { ...editing.product, ...patch } }); }
  async function saveEditing() {
    if (!editing) return;
    const ok = await action({ action: 'product-save', product: editing.product }, '商品已保存');
    if (ok) setEditing(null);
  }
  async function batchProducts(active: boolean | null) {
    const list = productsDraft.filter((p) => selectedProducts[p.id]);
    if (list.length === 0) return setError('请先勾选商品');
    if (active === null && !window.confirm(`确定删除选中的 ${list.length} 个商品吗？`)) return;
    setBusy(true); setError('');
    try {
      for (const p of list) {
        if (active === null) {
          const r = await api('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'product-delete', id: p.id }) });
          if (!r.ok) throw new Error('操作失败');
        } else {
          const r = await api('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'product-save', product: { ...p, active } }) });
          if (!r.ok) throw new Error('操作失败');
        }
      }
      setSelectedProducts({}); setMsg('批量操作完成'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : '批量操作失败'); }
    finally { setBusy(false); }
  }

  const merchantName = (id?: string) => merchantsDraft.find((m) => m.id === id)?.name || '未归属商家';
  const productMerchantId = (productId: string) => productsDraft.find((p) => p.id === productId)?.merchantId || '';

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    return data.orders.filter((o) => {
      if (orderStatus !== 'all' && o.status !== orderStatus) return false;
      if (orderMerchant !== 'all') {
        const mids = new Set(o.items.map((it) => productMerchantId(it.productId)));
        if (!mids.has(orderMerchant)) return false;
      }
      if (orderDate && dateCN(o.createdAt) !== orderDate) return false;
      if (orderQuery) {
        const q = orderQuery.toLowerCase();
        if (!o.code.includes(q) && !(o.name || '').toLowerCase().includes(q) && !(o.phone || '').includes(q)) return false;
      }
      return true;
    });
  }, [data, orderStatus, orderMerchant, orderDate, orderQuery, productsDraft]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return productsDraft.filter((p) => {
      if (productMerchant !== 'all' && p.merchantId !== productMerchant) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q) || merchantName(p.merchantId).toLowerCase().includes(q);
    });
  }, [productsDraft, productSearch, productMerchant, merchantsDraft]);

  const todayStats = useMemo(() => {
    if (!data) return { total: 0, pending: 0, ready: 0, revenue: 0 };
    const today = todayCN();
    const list = data.orders.filter((o) => o.status !== 'cancelled' && dateCN(o.createdAt) === today);
    return {
      total: list.length,
      pending: list.filter((o) => o.status === 'pending_payment').length,
      ready: list.filter((o) => o.status === 'ready').length,
      revenue: Math.round(list.reduce((s, o) => s + o.total, 0) * 100) / 100,
    };
  }, [data]);

  const pendingAudit = (data?.pendingLeaders.length ?? 0) + (data?.pendingRiders.length ?? 0);

  if (authed === null) return <div className="wrap wide"><div className="empty">加载中…</div></div>;

  if (!authed) {
    return (
      <div className="wrap">
        <div className="topbar">
          <div className="brand"><div className="logo">🔐</div><div><h1>管理后台</h1><p>团长 / 董事账号登录</p></div></div>
          <div className="top-links"><Link href="/">返回菜单</Link></div>
        </div>
        <div className="card">
          <div className="field"><label>账号</label><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="用户名" onKeyDown={(e) => e.key === 'Enter' && login()} /></div>
          <div className="field"><label>密码</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="密码" onKeyDown={(e) => e.key === 'Enter' && login()} /></div>
          {loginError && <div className="error">{loginError}</div>}
          <button className="btn block" onClick={login}>登录</button>
          <p className="muted" style={{ marginTop: 10 }}>团长账号通过董事生成的邀请链接注册，并经董事审核后使用。</p>
        </div>
      </div>
    );
  }
  if (!data) return <div className="wrap wide"><div className="empty">加载中…</div></div>;
  const s = settingsDraft ?? data.settings;

  return (
    <div className="wrap wide admin-wrap">
      <div className="topbar">
        <div className="brand"><div className="logo">🧾</div><div><h1>{data.user.role === 'director' ? '董事后台' : '团长后台'}</h1><p>{data.user.name || data.user.username} · {data.now}</p></div></div>
        <div className="top-links"><Link href="/">菜单</Link><button onClick={logout}>退出</button></div>
      </div>
      {error && <div className="error">{error}</div>}
      {msg && <div className="notice toast">{msg}</div>}

      {tab === 'home' && (
        <div>
          <div className="stats">
            <div className="stat"><b>{todayStats.total}</b><span>今日订单</span></div>
            <div className="stat"><b>{todayStats.pending}</b><span>待付款</span></div>
            <div className="stat"><b>{todayStats.ready}</b><span>待取货</span></div>
            <div className="stat"><b>¥{todayStats.revenue}</b><span>今日营业额</span></div>
          </div>
          <div className="card" style={{ marginBottom: 10 }}>
            <b>待处理</b>
            <div className="list-row" onClick={() => { setTab('orders'); setOrderStatus('pending_payment'); }}>
              <span>待付款订单</span><span className="badge pending_payment">{data.stats.pending} 单</span>
            </div>
            <div className="list-row" onClick={() => { setTab('orders'); setOrderStatus('ready'); }}>
              <span>待取货订单</span><span className="badge ready">{data.stats.ready} 单</span>
            </div>
            {pendingAudit > 0 && (
              <div className="list-row" onClick={() => { setTab('more'); setSub('audit'); }}>
                <span>待审核账号</span><span className="badge pending_payment">{pendingAudit} 个</span>
              </div>
            )}
          </div>
          <div className="card">
            <b>快捷操作</b>
            <div className="admin-actions">
              <button className="btn small" onClick={() => { setTab('more'); setSub('settings'); }}>改公告 / 设置</button>
              <button className="btn small" onClick={() => { setTab('more'); setSub('merchants'); }}>商家一键上架</button>
              <button className="btn small" onClick={() => { setTab('more'); setSub('invite'); }}>邀请团长</button>
              <button className="btn small gray" disabled={busy} onClick={() => saveSettings({ paused: !s.paused }, s.paused ? '已恢复接单' : '已暂停接单')}>{s.paused ? '恢复接单' : '暂停接单'}</button>
              {!notifyOn && <button className="btn small" onClick={enableNotify}>🔔 开启通知</button>}
            </div>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div>
          <div className="seg">
            {([['all', '全部'], ['pending_payment', '待付款'], ['paid', '已付款'], ['ready', '可取货'], ['completed', '已完成'], ['cancelled', '已取消']] as [string, string][]).map(([k, v]) => (
              <button key={k} className={orderStatus === k ? 'active' : ''} onClick={() => setOrderStatus(k)}>{v}</button>
            ))}
          </div>
          <div className="card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={orderQuery} onChange={(e) => setOrderQuery(e.target.value)} placeholder="搜索订单号/姓名/手机" style={{ flex: 1, border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', fontSize: 13 }} />
              <button className="btn small gray" onClick={() => setFilterOpen(!filterOpen)}>筛选</button>
            </div>
            {filterOpen && (
              <div className="row2" style={{ marginTop: 8 }}>
                <div className="field"><label>商家</label>
                  <select value={orderMerchant} onChange={(e) => setOrderMerchant(e.target.value)}>
                    <option value="all">全部</option>
                    {merchantsDraft.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>
                <div className="field"><label>日期</label><input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} /></div>
              </div>
            )}
            <div className="admin-actions">
              <button className="btn small" disabled={busy} onClick={() => batchOrderStatus('paid')}>批量已付款</button>
              <button className="btn small" disabled={busy} onClick={() => batchOrderStatus('ready')}>批量可取货</button>
              <button className="btn small" disabled={busy} onClick={() => batchOrderStatus('completed')}>批量完成</button>
              <button className="btn small danger" disabled={busy} onClick={() => batchOrderStatus('cancelled')}>批量取消</button>
            </div>
          </div>
          {filteredOrders.length === 0 && <div className="empty">没有符合条件的订单</div>}
          {filteredOrders.map((o) => {
            const open = expandedOrder === o.id;
            return (
              <div className="card" key={o.id} style={{ marginBottom: 8, padding: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} onClick={() => setExpandedOrder(open ? '' : o.id)}>
                  <input type="checkbox" checked={!!selectedOrders[o.id]} onChange={(e) => { e.stopPropagation(); setSelectedOrders({ ...selectedOrders, [o.id]: e.target.checked }); }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{o.code} · {o.name}（{o.className}）</div>
                    <div className="muted">{o.pickupLabel || ''} {o.pickupTime} · {o.deliveryMethod === 'delivery' ? '送货上门' : '自取'} · {o.paymentMethod === 'cash' ? '现金' : '扫码'}</div>
                  </div>
                  {o.proofFileId && (
                    <button type="button" className="proof-thumb" onClick={(e) => { e.stopPropagation(); setPreview({ url: `/api/file?id=${o.proofFileId}`, title: `付款凭证 ${o.code}` }); }}>
                      <img src={`/api/file?id=${o.proofFileId}`} alt="付款凭证" />
                    </button>
                  )}
                  <div style={{ textAlign: 'right' }}>
                    <div className="price">¥{o.total}</div>
                    <span className={`badge ${o.status}`}>{STATUS_LABEL[o.status]}</span>
                  </div>
                </div>
                {open && (
                  <div style={{ marginTop: 8 }}>
                    <div className="order-meta">
                      {o.deliveryMethod === 'delivery' ? `送货上门：${o.deliveryAddress}（配送费 ¥${o.deliveryFee || 0}）` : `自取：${o.pickupPoint}`}
                      {o.phone ? ` · ${o.phone}` : ''} · {new Date(o.createdAt).toLocaleString('zh-CN', { hour12: false })}
                      <br />
                      {o.paymentMethod === 'cash' ? `现金：给 ¥${o.cashGiven}，应找 ¥${o.cashChange}` : '扫码支付'}
                      {` · ${o.preorder ? `预订 ${o.pickupDate} ` : ''}${o.pickupLabel || ''} ${o.pickupTime}`}
                      {o.note ? ` · 备注：${o.note}` : ''}
                    </div>
                    <div className="order-items">{o.items.map((it, i) => <div key={i}><span>{it.name} × {it.qty}{it.note ? `（${it.note}）` : ''}</span><span>¥{it.price * it.qty}</span></div>)}</div>
                    <div className="order-meta" style={{ marginTop: 6 }}>
                      付款凭证：{o.proofFileId ? <button type="button" className="link-btn" onClick={() => setPreview({ url: `/api/file?id=${o.proofFileId}`, title: `付款凭证 ${o.code}` })}>查看大图</button> : '未上传'}
                      {o.riderId && <> · 送货员：{data.riders.find((r) => r.id === o.riderId)?.name || data.riders.find((r) => r.id === o.riderId)?.username || '已接单'}</>}
                      {o.paymentMethod === 'cash' && <> · 团长收款凭证：{o.cashProofFileId ? <button type="button" className="link-btn" onClick={() => setPreview({ url: `/api/file?id=${o.cashProofFileId}`, title: `收款凭证 ${o.code}` })}>查看大图</button> : '未上传'}</>}
                      {o.rating && <><br />评价：{'★'.repeat(o.rating.stars)}{'☆'.repeat(5 - o.rating.stars)} {o.rating.comment || ''}</>}
                    </div>
                    {o.paymentMethod === 'cash' && !o.cashProofFileId && (
                      <div className="field" style={{ marginTop: 6 }}>
                        <label>上传团长收到的现金照片（凭证）</label>
                        <input type="file" accept="image/*" disabled={uploading} onChange={(e) => uploadCashProof(o.id, e)} />
                      </div>
                    )}
                    <div className="admin-actions">
                      {!['paid', 'cancelled', 'completed'].includes(o.status) && <button className="btn small" disabled={busy} onClick={() => setStatus(o.id, 'paid')}>标记已付款</button>}
                      {o.status === 'paid' && <button className="btn small" disabled={busy} onClick={() => setStatus(o.id, 'ready')}>标记可取货</button>}
                      {o.status === 'ready' && <button className="btn small" disabled={busy} onClick={() => setStatus(o.id, 'completed')}>标记已完成</button>}
                      {!['cancelled', 'completed'].includes(o.status) && <button className="btn small danger" disabled={busy} onClick={() => setStatus(o.id, 'cancelled')}>取消订单</button>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'products' && !editing && (
        <div>
          <div className="card" style={{ marginBottom: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="搜索商品 / 分类 / 商家" style={{ flex: 1, border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', fontSize: 13 }} />
              <button className="btn small" onClick={() => setImportOpen(!importOpen)}>导入</button>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <select value={productMerchant} onChange={(e) => setProductMerchant(e.target.value)} style={{ flex: 1, border: '1px solid var(--line)', borderRadius: 8, padding: '7px 8px', fontSize: 13 }}>
                <option value="all">全部商家</option>
                {merchantsDraft.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <button className="btn small" onClick={() => openEditor({ id: '', name: '', category: '', merchantId: merchantsDraft[0]?.id || '', price: 0, spec: '', stock: 20, active: true, sort: 99, emoji: '🍽️', slots: (s.pickupTimes ?? []).map((t) => t.label) }, true)}>＋ 新增商品</button>
            </div>
            {importOpen && (
              <div style={{ marginTop: 10 }}>
                <input type="file" accept=".xlsx,.csv" disabled={uploading} onChange={importMenuFile} />
                <label className="check" style={{ marginTop: 6 }}><input type="checkbox" checked={importReplace} onChange={(e) => setImportReplace(e.target.checked)} />导入前清空现有商品和商家</label>
              </div>
            )}
            <div className="admin-actions">
              <button className="btn small" disabled={busy} onClick={() => batchProducts(true)}>批量上架</button>
              <button className="btn small gray" disabled={busy} onClick={() => batchProducts(false)}>批量下架</button>
              <button className="btn small danger" disabled={busy} onClick={() => batchProducts(null)}>批量删除</button>
            </div>
          </div>
          <div className="card">
            {filteredProducts.map((p) => (
              <div className="list-row" key={p.id}>
                <input type="checkbox" checked={!!selectedProducts[p.id]} onChange={(e) => setSelectedProducts({ ...selectedProducts, [p.id]: e.target.checked })} />
                {p.image ? <img src={`/api/file?id=${p.image}`} alt="" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover' }} /> : <span style={{ fontSize: 22 }}>{p.emoji || '🍽️'}</span>}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</div>
                  <div className="muted">{merchantName(p.merchantId)} · ¥{p.price} · 库存 {p.stock}</div>
                </div>
                <button className={`btn small ${p.active ? '' : 'gray'}`} disabled={busy} onClick={() => action({ action: 'product-save', product: { ...p, active: !p.active } }, p.active ? '已下架' : '已上架')}>{p.active ? '在售' : '已下架'}</button>
                <button className="btn small ghost" onClick={() => openEditor(p)}>编辑</button>
              </div>
            ))}
            {filteredProducts.length === 0 && <div className="empty">没有找到商品</div>}
          </div>
        </div>
      )}

      {tab === 'products' && editing && (
        <div className="card">
          <div className="sheet-head">
            <b>{editing.isNew ? '新增商品' : '编辑商品'}</b>
            <button className="btn small gray" onClick={() => setEditing(null)}>返回</button>
          </div>
          <div className="field"><label>名称</label><input value={editing.product.name} onChange={(e) => updateEditing({ name: e.target.value })} /></div>
          <div className="row2">
            <div className="field"><label>分类</label><input value={editing.product.category} onChange={(e) => updateEditing({ category: e.target.value })} /></div>
            <div className="field"><label>商家</label>
              <select value={editing.product.merchantId || ''} onChange={(e) => updateEditing({ merchantId: e.target.value })}>
                <option value="">未归属</option>
                {merchantsDraft.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          </div>
          <div className="row2">
            <div className="field"><label>价格（元）</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input type="number" step="0.5" value={editing.product.price} onChange={(e) => updateEditing({ price: Number(e.target.value) })} />
                <button type="button" className="btn small gray" onClick={() => updateEditing({ price: Math.max(0, (Number(editing.product.price) || 0) - 0.5) })}>−</button>
                <button type="button" className="btn small gray" onClick={() => updateEditing({ price: (Number(editing.product.price) || 0) + 0.5 })}>+</button>
              </div>
            </div>
            <div className="field"><label>库存</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input type="number" value={editing.product.stock} onChange={(e) => updateEditing({ stock: Number(e.target.value) })} />
                <button type="button" className="btn small gray" onClick={() => updateEditing({ stock: Math.max(0, (Number(editing.product.stock) || 0) - 1) })}>−</button>
                <button type="button" className="btn small gray" onClick={() => updateEditing({ stock: (Number(editing.product.stock) || 0) + 1 })}>+</button>
              </div>
            </div>
          </div>
          <div className="row2">
            <div className="field"><label>规格</label><input value={editing.product.spec ?? ''} onChange={(e) => updateEditing({ spec: e.target.value })} /></div>
            <div className="field"><label>图标 / 图片</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input value={editing.product.emoji ?? ''} onChange={(e) => updateEditing({ emoji: e.target.value })} style={{ flex: 1 }} />
                <input type="file" accept="image/*" disabled={uploading} onChange={uploadProductImage} style={{ width: 90 }} />
                {editing.product.image && <img src={`/api/file?id=${editing.product.image}`} alt="" style={{ width: 34, height: 34, borderRadius: 6, objectFit: 'cover' }} />}
              </div>
            </div>
          </div>
          <div className="field"><label>出现在哪些取餐时段</label>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {(s.pickupTimes ?? []).map((t) => (
                <label className="check" key={t.label}>
                  <input type="checkbox" checked={(editing.product.slots ?? []).includes(t.label)} onChange={(e) => {
                    const cur = new Set(editing.product.slots ?? []);
                    if (e.target.checked) cur.add(t.label); else cur.delete(t.label);
                    updateEditing({ slots: Array.from(cur) });
                  }} />
                  {t.label}
                </label>
              ))}
            </div>
          </div>
          <div className="field"><label>每件个数（几个算 1 件；包子/饼类填 3）</label><input type="number" min={1} value={editing.product.perUnit ?? 1} onChange={(e) => updateEditing({ perUnit: Math.max(1, Number(e.target.value) || 1) })} /></div>
          <div className="field"><label>规格选项</label><OptionEditor p={editing.product} onChange={(o) => updateEditing({ options: o })} /></div>
          <div className="field"><label>口味（逗号分隔）</label><input value={(editing.product.flavors ?? []).join(',')} onChange={(e) => updateEditing({ flavors: e.target.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean) })} /></div>
          <label className="check" style={{ marginBottom: 12 }}><input type="checkbox" checked={editing.product.active} onChange={(e) => updateEditing({ active: e.target.checked })} />上架</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={saveEditing}>保存商品</button>
            {!editing.isNew && <button className="btn danger" disabled={busy} onClick={() => { if (window.confirm(`确定删除「${editing.product.name}」吗？`)) { action({ action: 'product-delete', id: editing.product.id }, '已删除'); setEditing(null); } }}>删除</button>}
          </div>
        </div>
      )}

      {tab === 'more' && !sub && (
        <div className="card">
          <div className="list-row" onClick={() => setSub('merchants')}><span>🏪 商家管理</span><span className="muted">一键上架 / 下架</span></div>
          <div className="list-row" onClick={() => setSub('services')}><span>🧩 服务模块</span><span className="muted">校园服务入口</span></div>
          <div className="list-row" onClick={() => setSub('submissions')}><span>📝 投稿 / 商家入驻</span>{data.submissions.filter((x) => x.status === 'pending').length > 0 && <span className="badge-dot">{data.submissions.filter((x) => x.status === 'pending').length}</span>}</div>
          <div className="list-row" onClick={() => setSub('settings')}><span>⚙️ 店铺设置</span><span className="muted">公告、时段、配送费</span></div>
          <div className="list-row" onClick={() => setSub('audit')}><span>✅ 审核</span>{pendingAudit > 0 && <span className="badge-dot">{pendingAudit}</span>}</div>
          <div className="list-row" onClick={() => setSub('invite')}><span>✉️ 邀请团长</span><span className="muted">生成邀请链接</span></div>
          {data.isDirector && <div className="list-row" onClick={() => setSub('logs')}><span>📋 日志与备份</span><span className="muted">董事</span></div>}
          <div className="muted" style={{ marginTop: 10 }}>在浏览器菜单选择「添加到主屏幕」即可把后台当 App 使用，打开后可在首页开启消息通知。</div>
        </div>
      )}

      {tab === 'more' && sub && (
        <div>
          <div style={{ marginBottom: 10 }}><button className="btn small ghost" onClick={() => setSub(null)}>← 返回更多</button></div>

          {sub === 'merchants' && (
            <div>
              <div className="card" style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="muted">每日自动保存上架状态，可一键恢复前一天</span>
                <button className="btn small" disabled={busy} onClick={() => { if (window.confirm('确定用前一天模板覆盖当前上架与时段状态吗？')) action({ action: 'restore-template' }, '已恢复昨日模板'); }}>恢复昨日模板</button>
              </div>
              {merchantsDraft.map((m, idx) => {
                const count = productsDraft.filter((p) => p.merchantId === m.id).length;
                const activeCount = productsDraft.filter((p) => p.merchantId === m.id && p.active).length;
                return (
                  <div className="product-edit" key={m.id}>
                    <div className="row">
                      <input value={m.name} placeholder="商家名称" onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, name: e.target.value } : x))} />
                      <input value={m.emoji ?? ''} placeholder="图标" onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, emoji: e.target.value } : x))} />
                    </div>
                    <div className="row">
                      <input value={m.desc ?? ''} placeholder="简介" onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, desc: e.target.value } : x))} />
                      <input type="number" value={m.sort ?? idx + 1} placeholder="排序" onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, sort: Number(e.target.value) } : x))} />
                    </div>
                    <div className="muted" style={{ marginBottom: 8 }}>已上架 {activeCount} / {count} 个商品</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <label className="check"><input type="checkbox" checked={m.active} onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, active: e.target.checked } : x))} />营业中</label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn small" disabled={busy} onClick={() => action({ action: 'merchant-save', merchant: m }, '商家已保存')}>保存</button>
                        <button className="btn small" disabled={busy} onClick={() => action({ action: 'merchant-publish', id: m.id, active: true }, '已一键上架全店商品')}>一键上架</button>
                        <button className="btn small gray" disabled={busy} onClick={() => { if (window.confirm(`确定一键下架「${m.name}」全店商品吗？`)) action({ action: 'merchant-publish', id: m.id, active: false }, '已一键下架'); }}>一键下架</button>
                        <button className="btn small danger" disabled={busy} onClick={() => { if (window.confirm(`确定删除商家「${m.name}」吗？`)) action({ action: 'merchant-delete', id: m.id }, '已删除'); }}>删除</button>
                      </div>
                    </div>
                  </div>
                );
              })}
              <button className="btn ghost block" onClick={() => setMerchantsDraft((l) => [...l, { id: `m-new-${Date.now().toString(36)}`, name: '', emoji: '🏪', desc: '', active: true, sort: l.length + 1 }])}>＋ 新增商家</button>
            </div>
          )}

          {sub === 'submissions' && (
            <div className="card">
              <b>学生投稿 / 商家入驻</b>
              {data.submissions.length === 0 && <div className="muted" style={{ marginTop: 8 }}>暂无投稿</div>}
              {data.submissions.map((it) => (
                <div className="admin-order" key={it.id} style={{ marginTop: 10 }}>
                  <div className="order-head">
                    <span className="code">{it.type === 'merchant' ? '🏪 商家入驻' : '🍽️ 学生想吃的'} · {it.name || '匿名'}</span>
                    <span className={`badge ${it.status === 'done' ? 'completed' : 'pending_payment'}`}>{it.status === 'done' ? '已处理' : '待处理'}</span>
                  </div>
                  <div className="order-meta">{it.content}<br />联系：{it.contact || '未填'} · {new Date(it.createdAt).toLocaleString('zh-CN', { hour12: false })}</div>
                  <div className="admin-actions">
                    {it.status !== 'done' && <button className="btn small" disabled={busy} onClick={() => action({ action: 'submission-status', id: it.id, status: 'done' }, '已标记处理')}>标记已处理</button>}
                    {it.status === 'done' && <button className="btn small gray" disabled={busy} onClick={() => action({ action: 'submission-status', id: it.id, status: 'pending' }, '已恢复待处理')}>恢复待处理</button>}
                    <button className="btn small danger" disabled={busy} onClick={() => { if (window.confirm('确定删除这条投稿吗？')) action({ action: 'submission-delete', id: it.id }, '已删除'); }}>删除</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {sub === 'services' && (
            <div>
              {editingService ? (
                <div className="card">
                  <div className="sheet-head">
                    <b>{editingService.id ? '编辑服务模块' : '新增服务模块'}</b>
                    <button className="btn small gray" onClick={() => setEditingService(null)}>返回</button>
                  </div>
                  <div className="field"><label>名称 *</label><input value={editingService.name} onChange={(e) => setEditingService({ ...editingService, name: e.target.value })} placeholder="如 现金换微信" /></div>
                  <div className="field"><label>图标（emoji）</label><input value={editingService.emoji ?? ''} onChange={(e) => setEditingService({ ...editingService, emoji: e.target.value })} placeholder="如 💵" /></div>
                  <div className="field"><label>简介</label><input value={editingService.desc ?? ''} onChange={(e) => setEditingService({ ...editingService, desc: e.target.value })} placeholder="一句话介绍" /></div>
                  <div className="field"><label>详细说明</label><textarea value={editingService.content ?? ''} onChange={(e) => setEditingService({ ...editingService, content: e.target.value })} placeholder="兑换比例、时间、地点、注意事项…" /></div>
                  <div className="field"><label>图片（选填，收款码/位置图）</label>
                    <input type="file" accept="image/*" disabled={uploading} onChange={async (e) => {
                      const f = e.target.files?.[0]; if (!f || !editingService) return;
                      setUploading(true); setError('');
                      try { const id = await uploadImage(f); setEditingService({ ...editingService, image: id }); }
                      catch (err) { setError(err instanceof Error ? err.message : '上传失败'); }
                      finally { setUploading(false); }
                    }} />
                    {editingService.image && <img src={`/api/file?id=${editingService.image}`} alt="预览" style={{ width: 120, borderRadius: 8, marginTop: 6 }} />}
                  </div>
                  <div className="field"><label>链接（选填）</label><input value={editingService.link ?? ''} onChange={(e) => setEditingService({ ...editingService, link: e.target.value })} placeholder="https://…" /></div>
                  <div className="row2">
                    <div className="field"><label>排序（小的在前）</label><input type="number" value={editingService.sort ?? 0} onChange={(e) => setEditingService({ ...editingService, sort: Number(e.target.value) })} /></div>
                    <div className="field"><label>状态</label>
                      <label className="check" style={{ paddingTop: 10 }}><input type="checkbox" checked={editingService.active} onChange={(e) => setEditingService({ ...editingService, active: e.target.checked })} />上架</label>
                    </div>
                  </div>
                  <button className="btn block" disabled={busy || uploading} onClick={async () => {
                    const ok = await action({ action: 'service-save', service: editingService }, '服务已保存');
                    if (ok) setEditingService(null);
                  }}>保存服务</button>
                </div>
              ) : (
                <div>
                  <div className="card" style={{ marginBottom: 10 }}>
                    {servicesDraft.length === 0 && <div className="muted">还没有服务模块，点下方「新增服务」添加</div>}
                    {servicesDraft.map((sv, idx) => (
                      <div className="list-row" key={sv.id}>
                        <span style={{ fontSize: 22 }}>{sv.emoji || '✨'}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{sv.name}</div>
                          <div className="muted">{sv.desc || ''}</div>
                        </div>
                        <span className={`badge ${sv.active ? 'completed' : 'cancelled'}`}>{sv.active ? '上架中' : '已下架'}</span>
                        <button className="btn small gray" disabled={busy || idx === 0} onClick={() => moveService(idx, -1)}>↑</button>
                        <button className="btn small gray" disabled={busy || idx === servicesDraft.length - 1} onClick={() => moveService(idx, 1)}>↓</button>
                        <button className="btn small ghost" onClick={() => setEditingService({ ...sv })}>编辑</button>
                        <button className="btn small danger" disabled={busy} onClick={() => { if (window.confirm(`确定删除服务「${sv.name}」吗？`)) action({ action: 'service-delete', id: sv.id }, '已删除'); }}>删除</button>
                      </div>
                    ))}
                  </div>
                  <button className="btn ghost block" onClick={() => setEditingService({ id: '', name: '', emoji: '✨', desc: '', content: '', image: '', link: '', active: true, sort: servicesDraft.length + 1 })}>＋ 新增服务</button>
                </div>
              )}
            </div>
          )}

          {sub === 'settings' && (
            <div>
              <div className="card" style={{ marginBottom: 10 }}>
                <b>首页公告</b>
                <div className="field" style={{ marginTop: 8 }}><textarea value={s.announcement} onChange={(e) => setSettingsDraft({ ...s, announcement: e.target.value })} placeholder="学生打开首页会看到" /></div>
                <div className="field">
                  <label>公告图片（选填，本地上传）</label>
                  <input type="file" accept="image/*" disabled={uploading} onChange={uploadAnnouncementImage} />
                  {s.announcementImage && <img src={`/api/file?id=${s.announcementImage}`} alt="公告图" style={{ width: 120, borderRadius: 8, marginTop: 6 }} />}
                </div>
                <button className="btn small" disabled={busy} onClick={() => saveSettings({ announcement: s.announcement }, '公告已保存')}>保存公告</button>
              </div>

              <div className="card" style={{ marginBottom: 10 }}>
                <b>取餐时段</b>
                <div className="field" style={{ marginTop: 8 }}>
                  <label>每行一个：名称 时间（如 中午 12:10）</label>
                  <textarea value={pickupText} onChange={(e) => setPickupText(e.target.value)} />
                </div>
                <button className="btn small" disabled={busy} onClick={() => {
                  const list = parsePickupTimes(pickupText);
                  if (!list || list.length === 0) { setError('取餐时段格式不对：每行写「名称 时间」，例如：中午 12:10'); return; }
                  saveSettings({ pickupTimes: list }, '取餐时段已保存');
                }}>保存取餐时段</button>
              </div>

              <div className="card" style={{ marginBottom: 10 }}>
                <b>取货点</b>
                <div className="field" style={{ marginTop: 8 }}><input value={s.pickupPoints.join('，')} onChange={(e) => setSettingsDraft({ ...s, pickupPoints: e.target.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean) })} /></div>
                <button className="btn small" disabled={busy} onClick={() => saveSettings({ pickupPoints: s.pickupPoints }, '取货点已保存')}>保存取货点</button>
              </div>

              <div className="card" style={{ marginBottom: 10 }}>
                <b>联系团长</b>
                <div className="field" style={{ marginTop: 8 }}><input value={s.contact ?? ''} onChange={(e) => setSettingsDraft({ ...s, contact: e.target.value })} placeholder="微信号 / 手机号，展示给学生" /></div>
                <button className="btn small" disabled={busy} onClick={() => saveSettings({ contact: s.contact ?? '' }, '联系方式已保存')}>保存联系方式</button>
              </div>

              <div className="card" style={{ marginBottom: 10 }}>
                <b>商家收款码</b>
                <div className="field" style={{ marginTop: 8 }}>
                  <input type="file" accept="image/*" disabled={uploading} onChange={uploadQr} />
                  {s.qrFileId && <img src={`/api/file?id=${s.qrFileId}`} alt="收款码预览" style={{ width: 120, borderRadius: 10, marginTop: 8 }} />}
                </div>
              </div>

              <div className="card" style={{ marginBottom: 10 }}>
                <b>配送费（按件计费，仅送到教室收费）</b>
                <div className="muted" style={{ margin: '6px 0' }}>早上时段</div>
                <div className="row2">
                  <div className="field"><label>基础费（元）</label><input type="number" step="0.1" value={s.morningFee?.base ?? 1} onChange={(e) => setSettingsDraft({ ...s, morningFee: { base: Number(e.target.value), included: s.morningFee?.included ?? 3, extra: s.morningFee?.extra ?? 0.25 } })} /></div>
                  <div className="field"><label>包含件数</label><input type="number" value={s.morningFee?.included ?? 3} onChange={(e) => setSettingsDraft({ ...s, morningFee: { base: s.morningFee?.base ?? 1, included: Number(e.target.value), extra: s.morningFee?.extra ?? 0.25 } })} /></div>
                </div>
                <div className="field"><label>超出包含件数后每件加价（元）</label><input type="number" step="0.05" value={s.morningFee?.extra ?? 0.25} onChange={(e) => setSettingsDraft({ ...s, morningFee: { base: s.morningFee?.base ?? 1, included: s.morningFee?.included ?? 3, extra: Number(e.target.value) } })} /></div>
                <div className="field"><label>中午/晚上 每件配送费（元）</label><input type="number" step="0.1" value={s.otherFeePerUnit ?? 0.8} onChange={(e) => setSettingsDraft({ ...s, otherFeePerUnit: Number(e.target.value) })} /></div>
                <button className="btn small" disabled={busy} onClick={() => saveSettings({ morningFee: s.morningFee ?? { base: 1, included: 3, extra: 0.25 }, otherFeePerUnit: s.otherFeePerUnit ?? 0.8 }, '配送费已保存')}>保存配送费</button>
              </div>

              <div className="card" style={{ marginBottom: 10 }}>
                <b>送货员注册问题</b>
                <div className="field" style={{ marginTop: 8 }}><textarea value={(s.riderQuestions ?? []).join('\n')} onChange={(e) => setSettingsDraft({ ...s, riderQuestions: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} /></div>
                <button className="btn small" disabled={busy} onClick={() => saveSettings({ riderQuestions: s.riderQuestions ?? [] }, '问题已保存')}>保存问题</button>
              </div>

              <div className="card" style={{ marginBottom: 10 }}>
                <b>消息通知（微信推送）</b>
                <p className="muted" style={{ marginTop: 6 }}>团长微信关注 PushPlus 或 Server酱公众号并绑定后，有新订单/申请会自动推送到微信。</p>
                <div className="field">
                  <label>推送渠道</label>
                  <select
                    value={s.notify?.channel ?? 'pushplus'}
                    onChange={(e) => setSettingsDraft({ ...s, notify: { channel: e.target.value, token: s.notify?.token ?? '', events: s.notify?.events ?? { orders: true, leaders: true, riders: true, submissions: true } } })}
                  >
                    <option value="pushplus">PushPlus（pushplus.plus）</option>
                    <option value="serverchan">Server酱（sct.ftqq.com）</option>
                    <option value="wecom">企业微信群机器人</option>
                    <option value="none">不启用</option>
                  </select>
                </div>
                <div className="field">
                  <label>Token / SendKey / Webhook</label>
                  <input
                    value={s.notify?.token ?? ''}
                    onChange={(e) => setSettingsDraft({ ...s, notify: { channel: s.notify?.channel ?? 'pushplus', token: e.target.value, events: s.notify?.events ?? { orders: true, leaders: true, riders: true, submissions: true } } })}
                    placeholder="PushPlus token / Server酱 SendKey / 企业微信 webhook 地址"
                  />
                </div>
                <div className="field">
                  <label>通知哪些事件</label>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {([['orders', '新订单'], ['leaders', '团长申请'], ['riders', '送货员申请'], ['submissions', '投稿/入驻']] as const).map(([k, v]) => (
                      <label className="check" key={k}>
                        <input
                          type="checkbox"
                          checked={s.notify?.events?.[k] !== false}
                          onChange={(e) => setSettingsDraft({
                            ...s,
                            notify: {
                              channel: s.notify?.channel ?? 'pushplus',
                              token: s.notify?.token ?? '',
                              events: {
                                orders: s.notify?.events?.orders !== false,
                                leaders: s.notify?.events?.leaders !== false,
                                riders: s.notify?.events?.riders !== false,
                                submissions: s.notify?.events?.submissions !== false,
                                [k]: e.target.checked,
                              },
                            },
                          })}
                        />
                        {v}
                      </label>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn small" disabled={busy} onClick={() => saveSettings({ notify: s.notify ?? { channel: 'pushplus', token: '', events: { orders: true, leaders: true, riders: true, submissions: true } } }, '通知设置已保存')}>保存通知设置</button>
                  <button className="btn small ghost" disabled={busy} onClick={() => action({ action: 'notify-test' }, '已发送测试通知，请查看微信')}>发送测试</button>
                </div>
              </div>

              <div className="card">
                <label className="check" style={{ marginBottom: 10 }}><input type="checkbox" checked={s.paused} onChange={(e) => setSettingsDraft({ ...s, paused: e.target.checked })} />暂停接单</label>
                <button className="btn small" disabled={busy} onClick={() => saveSettings({ paused: s.paused }, s.paused ? '已暂停接单' : '已恢复接单')}>保存开关</button>
              </div>
            </div>
          )}

          {sub === 'audit' && (
            <div>
              <div className="card" style={{ marginBottom: 12 }}>
                <b>团长注册审核{data.isDirector ? '' : '（仅董事可审核）'}</b>
                {data.pendingLeaders.length === 0 && <div className="muted" style={{ marginTop: 8 }}>暂无待审核团长</div>}
                {data.pendingLeaders.map((u) => (
                  <div className="admin-order" key={u.id} style={{ marginTop: 10 }}>
                    <div>{u.name || u.username}（账号 {u.username}）</div>
                    <div className="muted">{u.phone || '未填电话'}</div>
                    {data.isDirector && (
                      <div className="admin-actions">
                        <button className="btn small" disabled={busy} onClick={() => action({ action: 'approve-user', userId: u.id }, '已通过')}>通过</button>
                        <button className="btn small danger" disabled={busy} onClick={() => { if (window.confirm('确定拒绝该团长申请吗？')) action({ action: 'reject-user', userId: u.id }, '已拒绝'); }}>拒绝</button>
                        <button className="btn small gray" disabled={busy} onClick={() => resetPassword(u.id, u.username)}>重置密码</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="card">
                <b>送货员注册审核</b>
                {data.pendingRiders.length === 0 && <div className="muted" style={{ marginTop: 8 }}>暂无待审核送货员</div>}
                {data.pendingRiders.map((u) => (
                  <div className="admin-order" key={u.id} style={{ marginTop: 10 }}>
                    <div>{u.name || u.username}（账号 {u.username}）</div>
                    <div className="muted">{u.className || ''} {u.phone || ''}</div>
                    {(u.answers ?? []).map((ans, i) => <div className="muted" key={i}>问{i + 1}：{ans}</div>)}
                    <div className="admin-actions">
                      <button className="btn small" disabled={busy} onClick={() => action({ action: 'approve-user', userId: u.id }, '已通过')}>通过</button>
                      <button className="btn small danger" disabled={busy} onClick={() => { if (window.confirm('确定拒绝该送货员申请吗？')) action({ action: 'reject-user', userId: u.id }, '已拒绝'); }}>拒绝</button>
                      {data.isDirector && <button className="btn small gray" disabled={busy} onClick={() => resetPassword(u.id, u.username)}>重置密码</button>}
                    </div>
                  </div>
                ))}
                {data.riders.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div className="muted" style={{ marginBottom: 6 }}>已通过送货员：</div>
                    {data.riders.map((r) => (
                      <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span>{r.name || r.username}</span>
                        {data.isDirector && <button className="btn small gray" onClick={() => resetPassword(r.id, r.username)}>重置密码</button>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {sub === 'invite' && (
            <div className="card">
              <b>团长邀请链接</b>
              <p className="muted">把链接发给要注册团长的人，注册后需董事审核通过。</p>
              <button className="btn" disabled={busy} onClick={createInvite}>生成邀请链接</button>
              {inviteUrl && (
                <div className="notice" style={{ marginTop: 10, wordBreak: 'break-all' }}>
                  {inviteUrl}
                  <div style={{ marginTop: 6 }}>
                    <button className="btn small" onClick={() => { navigator.clipboard?.writeText(inviteUrl); setMsg('已复制链接'); setTimeout(() => setMsg(''), 1500); }}>复制链接</button>
                  </div>
                </div>
              )}
              <div style={{ marginTop: 12 }}>
                {data.invites.map((inv) => (
                  <div className="muted" key={inv.token} style={{ marginBottom: 4 }}>{inv.token} · {inv.used ? '已使用' : '未使用'} · {new Date(inv.createdAt).toLocaleString('zh-CN', { hour12: false })}</div>
                ))}
              </div>
            </div>
          )}

          {sub === 'logs' && data.isDirector && (
            <div>
              <div className="card" style={{ marginBottom: 10 }}>
                <b>数据备份</b>
                <div className="admin-actions">
                  <button className="btn small" onClick={downloadBackup}>导出备份 JSON</button>
                  <label className="btn small ghost" style={{ cursor: 'pointer' }}>
                    导入备份
                    <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={importBackup} />
                  </label>
                </div>
                <p className="muted" style={{ marginTop: 8 }}>导入会覆盖当前商品、订单和设置（账号保留）。</p>
              </div>
              <div className="card" style={{ marginBottom: 10 }}>
                <b>图片清理</b>
                <p className="muted" style={{ marginTop: 6 }}>删除未被订单、商品或设置引用的图片文件。</p>
                <button className="btn small" disabled={busy} onClick={() => { if (window.confirm('确定清理无用图片吗？')) action({ action: 'cleanup-files' }, '清理完成'); }}>清理无用图片</button>
              </div>
              <div className="card">
                <b>操作日志</b>
                {data.logs.length === 0 && <div className="muted" style={{ marginTop: 8 }}>暂无日志</div>}
                {data.logs.map((l, i) => (
                  <div className="order-meta" key={i} style={{ borderBottom: '1px solid var(--line)', padding: '6px 0' }}>
                    {new Date(l.time).toLocaleString('zh-CN', { hour12: false })} · {l.user} · {l.action} {l.detail ? `· ${l.detail}` : ''}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="admin-nav">
        <button className={tab === 'home' ? 'active' : ''} onClick={() => { setTab('home'); setSub(null); }}><span>🏠</span><em>首页</em></button>
        <button className={tab === 'orders' ? 'active' : ''} onClick={() => { setTab('orders'); setSub(null); }}><span>📋</span><em>订单</em></button>
        <button className={tab === 'products' ? 'active' : ''} onClick={() => { setTab('products'); setSub(null); setEditing(null); }}><span>🍽️</span><em>商品</em></button>
        <button className={tab === 'more' ? 'active' : ''} onClick={() => { setTab('more'); setSub(null); }}><span>⋯</span><em>更多</em></button>
      </div>

      {preview && (
        <div className="modal-mask" onClick={() => setPreview(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <b>{preview.title}</b>
              <button className="btn small gray" onClick={() => setPreview(null)}>关闭</button>
            </div>
            <img src={preview.url} alt={preview.title} style={{ width: '100%', borderRadius: 10 }} />
            <div style={{ marginTop: 8, textAlign: 'center' }}>
              <a className="muted" href={preview.url} target="_blank" rel="noreferrer">在新窗口打开原图</a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
