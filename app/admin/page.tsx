'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Merchant, Order, OrderStatus, Product, Settings } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/types';
import type { SummaryRow } from '@/lib/summary';
import { uploadImage } from '@/lib/upload';
import { parseCSV, parseXlsx, rowsToMenu } from '@/lib/importExcel';

interface UserInfo { id: string; username: string; name: string; status: string; phone?: string; className?: string; answers?: string[]; }
interface InviteInfo { token: string; used: boolean; createdAt: string; }
interface LogInfo { time: string; user: string; role: string; action: string; detail: string; }
interface AdminData {
  user: { id: string; role: string; username: string; name: string };
  products: Product[];
  merchants: Merchant[];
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
  isDirector: boolean;
}
type Tab = 'summary' | 'orders' | 'products' | 'merchants' | 'settings' | 'audit' | 'invite' | 'logs';

async function api(url: string, init?: RequestInit, retries = 2): Promise<Response> {
  let last: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fetch(url, init);
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  throw last;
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
          <input value={c.label} placeholder="选项名（如 中份）" onChange={(e) => onChange([{ ...o, choices: o.choices.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) }])} />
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

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<Tab>('summary');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [productsDraft, setProductsDraft] = useState<Product[]>([]);
  const [merchantsDraft, setMerchantsDraft] = useState<Merchant[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<Settings | null>(null);
  const [pickupText, setPickupText] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [openMerchants, setOpenMerchants] = useState<Record<string, boolean>>({});
  const [orderStatus, setOrderStatus] = useState('all');
  const [orderMerchant, setOrderMerchant] = useState('all');
  const [orderDate, setOrderDate] = useState('');
  const [orderQuery, setOrderQuery] = useState('');
  const [selectedOrders, setSelectedOrders] = useState<Record<string, boolean>>({});
  const [importReplace, setImportReplace] = useState(true);

  async function load() {
    const res = await api('/api/admin/data', { cache: 'no-store' });
    if (res.status === 401) { setAuthed(false); return; }
    const d = await res.json();
    if (!res.ok) { setError(d.error || '加载失败'); setAuthed(true); return; }
    setData(d);
    setProductsDraft(d.products);
    setMerchantsDraft(d.merchants ?? []);
    setSettingsDraft(d.settings);
    setPickupText((d.settings.pickupTimes ?? []).map((t: { label: string; time: string }) => `${t.label} ${t.time}`).join('\n'));
    setAuthed(true);
  }
  useEffect(() => { load().catch(() => setError('网络异常，请稍后重试')); }, []);

  useEffect(() => {
    if (!authed || !data || tab !== 'orders') return;
    const t = setInterval(() => { if (!busy) load().catch(() => {}); }, 30000);
    return () => clearInterval(t);
  }, [authed, data, tab, busy]);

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

  async function action(payload: Record<string, unknown>, okMsg = '已保存') {
    setBusy(true); setError(''); setMsg('');
    try {
      const res = await api('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || '操作失败');
      setMsg(okMsg);
      await load();
      setTimeout(() => setMsg(''), 2000);
    } catch (e) { setError(e instanceof Error ? e.message : '操作失败'); }
    finally { setBusy(false); }
  }

  async function saveSettings(partial: Partial<Settings>, okMsg = '已保存') {
    await action({ action: 'settings', settings: partial }, okMsg);
  }
  function setStatus(id: string, status: OrderStatus) {
    if (status === 'cancelled' && !window.confirm('确定取消这个订单吗？库存会自动恢复。')) return;
    action({ action: 'order-status', id, status });
  }
  async function batchStatus(status: OrderStatus) {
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

  function updateDraft(id: string, patch: Partial<Product>) {
    setProductsDraft((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }
  function addProductDraft(merchantId: string) {
    setProductsDraft((list) => [...list, { id: `p-new-${Date.now().toString(36)}`, name: '', category: '', merchantId, price: 0, spec: '', stock: 20, active: true, sort: 99, emoji: '🍽️', slots: (settingsDraft?.pickupTimes ?? []).map((t) => t.label) }]);
  }

  async function uploadQr(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f || !settingsDraft) return;
    setUploading(true); setError('');
    try { const id = await uploadImage(f); await saveSettings({ qrFileId: id }, '收款码已保存'); }
    catch (err) { setError(err instanceof Error ? err.message : '上传失败'); }
    finally { setUploading(false); }
  }
  async function uploadProductImage(productId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setUploading(true); setError('');
    try { const id = await uploadImage(f); updateDraft(productId, { image: id }); setMsg('图片已上传，记得点保存商品'); }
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
  async function importMenuFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setUploading(true); setError('');
    try {
      const rows = /\.csv$/i.test(f.name) ? parseCSV(await f.text()) : await parseXlsx(f);
      const slotLabels = (settingsDraft?.pickupTimes ?? []).map((t) => t.label);
      const menu = rowsToMenu(rows, slotLabels);
      if (menu.products.length === 0) throw new Error('没有解析到商品，请检查表格格式（商家/分类/规格/价格）');
      if (!window.confirm(`解析到 ${menu.merchants.length} 个商家、${menu.products.length} 个商品，${importReplace ? '将清空现有商品和商家后导入' : '将追加/覆盖同 id 商品'}。继续吗？`)) return;
      await action({ action: 'import-products', ...menu, replace: importReplace }, `已导入 ${menu.products.length} 个商品`);
    } catch (err) { setError(err instanceof Error ? err.message : '导入失败'); }
    finally { setUploading(false); }
  }
  async function uploadAnnouncementImage(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setUploading(true); setError('');
    try { const id = await uploadImage(f); await saveSettings({ announcementImage: id }, '公告图片已保存'); }
    catch (err) { setError(err instanceof Error ? err.message : '上传失败'); }
    finally { setUploading(false); }
  }
  function downloadBackup() {
    window.open('/api/admin/backup', '_blank');
  }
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

  const merchantName = (id?: string) => merchantsDraft.find((m) => m.id === id)?.name || '未归属商家';
  const productMerchant = (productId: string) => productsDraft.find((p) => p.id === productId)?.merchantId || '';

  const groupedProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const filtered = productsDraft.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));
    const groups: { key: string; name: string; items: Product[] }[] = [];
    for (const m of merchantsDraft) {
      const items = filtered.filter((p) => p.merchantId === m.id);
      if (items.length) groups.push({ key: m.id, name: `${m.emoji || '🏪'} ${m.name}`, items });
    }
    const none = filtered.filter((p) => !p.merchantId);
    if (none.length) groups.push({ key: '__none', name: '未归属商家', items: none });
    return groups;
  }, [productsDraft, merchantsDraft, productSearch]);

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    return data.orders.filter((o) => {
      if (orderStatus !== 'all' && o.status !== orderStatus) return false;
      if (orderMerchant !== 'all') {
        const mids = new Set(o.items.map((it) => productMerchant(it.productId)));
        if (!mids.has(orderMerchant)) return false;
      }
      if (orderDate) {
        const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(o.createdAt));
        if (d !== orderDate) return false;
      }
      if (orderQuery) {
        const q = orderQuery.toLowerCase();
        if (!o.code.includes(q) && !(o.name || '').toLowerCase().includes(q) && !(o.phone || '').includes(q)) return false;
      }
      return true;
    });
  }, [data, orderStatus, orderMerchant, orderDate, orderQuery, productsDraft]);

  const summaryByMerchant = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, SummaryRow[]>();
    for (const row of data.summary) {
      const mid = productMerchant(row.productId) || '__none';
      if (!map.has(mid)) map.set(mid, []);
      map.get(mid)!.push(row);
    }
    return Array.from(map.entries()).map(([mid, rows]) => ({ mid, name: mid === '__none' ? '未归属商家' : merchantName(mid), rows }));
  }, [data, productsDraft, merchantsDraft]);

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
    <div className="wrap wide">
      <div className="topbar">
        <div className="brand"><div className="logo">🧾</div><div><h1>{data.user.role === 'director' ? '董事后台' : '团长后台'}</h1><p>{data.user.name || data.user.username} · {data.now}</p></div></div>
        <div className="top-links"><Link href="/">菜单</Link><button onClick={logout}>退出</button></div>
      </div>
      {error && <div className="error">{error}</div>}
      {msg && <div className="notice">{msg}</div>}

      <div className="stats">
        <div className="stat"><b>{data.stats.total}</b><span>有效订单</span></div>
        <div className="stat"><b>{data.stats.pending}</b><span>待付款</span></div>
        <div className="stat"><b>{data.stats.paid}</b><span>已付款</span></div>
        <div className="stat"><b>¥{data.stats.revenue}</b><span>营业额</span></div>
      </div>

      <div className="tabs-admin">
        <button className={tab === 'summary' ? 'active' : ''} onClick={() => setTab('summary')}>汇总</button>
        <button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>订单</button>
        <button className={tab === 'products' ? 'active' : ''} onClick={() => setTab('products')}>商品</button>
        <button className={tab === 'merchants' ? 'active' : ''} onClick={() => setTab('merchants')}>商家</button>
        <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>设置</button>
        <button className={tab === 'audit' ? 'active' : ''} onClick={() => setTab('audit')}>审核</button>
        <button className={tab === 'invite' ? 'active' : ''} onClick={() => setTab('invite')}>邀请</button>
        {data.isDirector && <button className={tab === 'logs' ? 'active' : ''} onClick={() => setTab('logs')}>日志</button>}
      </div>

      {tab === 'summary' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <a className="btn small ghost" href="/api/admin/export">导出 CSV</a>
          </div>
          {summaryByMerchant.length === 0 && <div className="card"><div className="empty">还没有订单</div></div>}
          {summaryByMerchant.map((g) => (
            <div className="card" key={g.mid} style={{ marginBottom: 10 }}>
              <b>{g.name}</b>
              <table className="table">
                <thead><tr><th>商品</th><th>数量</th><th>金额</th><th>备注</th></tr></thead>
                <tbody>{g.rows.map((r) => <tr key={r.productId}><td>{r.name}</td><td><b>{r.qty}</b></td><td>¥{r.amount}</td><td className="muted">{Array.from(new Set(r.notes)).join(' / ')}</td></tr>)}</tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div>
          <div className="card" style={{ marginBottom: 10 }}>
            <div className="row2">
              <div className="field"><label>状态</label>
                <select value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)}>
                  <option value="all">全部</option>
                  {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="field"><label>商家</label>
                <select value={orderMerchant} onChange={(e) => setOrderMerchant(e.target.value)}>
                  <option value="all">全部</option>
                  {merchantsDraft.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            </div>
            <div className="row2">
              <div className="field"><label>日期</label><input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} /></div>
              <div className="field"><label>搜索（订单号/姓名/手机）</label><input value={orderQuery} onChange={(e) => setOrderQuery(e.target.value)} /></div>
            </div>
            <div className="admin-actions">
              <button className="btn small" disabled={busy} onClick={() => batchStatus('paid')}>批量已付款</button>
              <button className="btn small" disabled={busy} onClick={() => batchStatus('ready')}>批量可取货</button>
              <button className="btn small" disabled={busy} onClick={() => batchStatus('completed')}>批量完成</button>
              <button className="btn small danger" disabled={busy} onClick={() => batchStatus('cancelled')}>批量取消</button>
            </div>
          </div>
          {filteredOrders.length === 0 && <div className="empty">没有符合条件的订单</div>}
          {filteredOrders.map((o) => (
            <div className="admin-order" key={o.id}>
              <div className="order-head">
                <label className="check" style={{ gap: 6 }}>
                  <input type="checkbox" checked={!!selectedOrders[o.id]} onChange={(e) => setSelectedOrders({ ...selectedOrders, [o.id]: e.target.checked })} />
                  <span className="code">{o.code} · {o.name}（{o.className}）</span>
                </label>
                <span className={`badge ${o.status}`}>{STATUS_LABEL[o.status]}</span>
              </div>
              <div className="order-meta">
                {o.deliveryMethod === 'delivery' ? `送货上门：${o.deliveryAddress}（小费 ¥${o.deliveryFee || 0}）` : `自取：${o.pickupPoint}`}
                {o.phone ? ` · ${o.phone}` : ''} · {new Date(o.createdAt).toLocaleString('zh-CN', { hour12: false })}
                <br />
                {o.paymentMethod === 'cash' ? `现金：给 ¥${o.cashGiven}，应找 ¥${o.cashChange}` : '扫码支付'}
                {` · ${o.preorder ? `预订 ${o.pickupDate} ` : ''}${o.pickupLabel || ''} ${o.pickupTime}`}
                {o.note ? ` · 备注：${o.note}` : ''}
              </div>
              <div className="order-items">{o.items.map((it, i) => <div key={i}><span>{it.name} × {it.qty}{it.note ? `（${it.note}）` : ''}</span><span>¥{it.price * it.qty}</span></div>)}</div>
              <div className="total-row" style={{ margin: '8px 0 0' }}><span className="muted">合计</span><b>¥{o.total}</b></div>
              <div className="order-meta" style={{ marginTop: 6 }}>
                付款凭证：{o.proofFileId ? <a href={`/api/file?id=${o.proofFileId}`} target="_blank" rel="noreferrer">查看截图</a> : '未上传'}
                {o.riderId && <> · 送货员：{data.riders.find((r) => r.id === o.riderId)?.name || data.riders.find((r) => r.id === o.riderId)?.username || '已接单'}</>}
                {o.rating && <><br />评价：{'★'.repeat(o.rating.stars)}{'☆'.repeat(5 - o.rating.stars)} {o.rating.comment || ''}</>}
                {o.paymentMethod === 'cash' && <> · 团长收款凭证：{o.cashProofFileId ? <a href={`/api/file?id=${o.cashProofFileId}`} target="_blank" rel="noreferrer">查看照片</a> : '未上传'}</>}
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
          ))}
        </div>
      )}

      {tab === 'products' && (
        <div>
          <div className="card" style={{ marginBottom: 10 }}>
            <b>批量导入商品（Excel / CSV）</b>
            <div className="field" style={{ marginTop: 8 }}>
              <input type="file" accept=".xlsx,.csv" disabled={uploading} onChange={importMenuFile} />
            </div>
            <label className="check"><input type="checkbox" checked={importReplace} onChange={(e) => setImportReplace(e.target.checked)} />导入前清空现有商品和商家</label>
            <p className="muted" style={{ marginTop: 6 }}>表格需含：商家/商品、分类、规格（SKU）、价格 列（与价格表格式一致）。</p>
          </div>
          <div className="field"><input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="搜索商品名称或分类" /></div>
          {groupedProducts.map((g) => {
            const open = openMerchants[g.key] ?? false;
            return (
              <div className="card" key={g.key} style={{ marginBottom: 10 }}>
                <button
                  className="btn small ghost"
                  style={{ width: '100%', justifyContent: 'space-between' }}
                  onClick={() => setOpenMerchants({ ...openMerchants, [g.key]: !open })}
                >
                  <span>{g.name}（{g.items.length}）</span><span>{open ? '收起' : '展开'}</span>
                </button>
                {open && (
                  <div style={{ marginTop: 10 }}>
                    {g.items.map((p) => (
                      <div className="product-edit" key={p.id}>
                        <div className="row"><input value={p.name} placeholder="名称" onChange={(e) => updateDraft(p.id, { name: e.target.value })} /><input value={p.category} placeholder="菜品分类" onChange={(e) => updateDraft(p.id, { category: e.target.value })} /></div>
                        <div className="row">
                          <div style={{ display: 'flex', gap: 6 }}>
                            <input type="number" step="0.5" value={p.price} placeholder="价格" onChange={(e) => updateDraft(p.id, { price: Number(e.target.value) })} />
                            <button type="button" className="btn small gray" onClick={() => updateDraft(p.id, { price: Math.max(0, (Number(p.price) || 0) - 0.5) })}>−</button>
                            <button type="button" className="btn small gray" onClick={() => updateDraft(p.id, { price: (Number(p.price) || 0) + 0.5 })}>+</button>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <input type="number" value={p.stock} placeholder="库存" onChange={(e) => updateDraft(p.id, { stock: Number(e.target.value) })} />
                            <button type="button" className="btn small gray" onClick={() => updateDraft(p.id, { stock: Math.max(0, (Number(p.stock) || 0) - 1) })}>−</button>
                            <button type="button" className="btn small gray" onClick={() => updateDraft(p.id, { stock: (Number(p.stock) || 0) + 1 })}>+</button>
                          </div>
                        </div>
                        <div className="row"><input value={p.spec ?? ''} placeholder="规格" onChange={(e) => updateDraft(p.id, { spec: e.target.value })} /><input value={p.emoji ?? ''} placeholder="图标" onChange={(e) => updateDraft(p.id, { emoji: e.target.value })} /></div>
                        <div className="field"><label>每件个数（几个算 1 件，默认 1；包子/饼类填 3）</label><input type="number" min={1} value={p.perUnit ?? 1} onChange={(e) => updateDraft(p.id, { perUnit: Math.max(1, Number(e.target.value) || 1) })} /></div>
                        <div className="row">
                          <select value={p.merchantId || ''} onChange={(e) => updateDraft(p.id, { merchantId: e.target.value })}>
                            <option value="">（未归属商家）</option>
                            {merchantsDraft.map((m) => <option key={m.id} value={m.id}>{m.emoji || '🏪'} {m.name}</option>)}
                          </select>
                          <div className="muted" style={{ alignSelf: 'center' }}>所属商家</div>
                        </div>
                        <div style={{ marginBottom: 8 }}>
                          <div className="muted" style={{ marginBottom: 4 }}>出现在哪些取餐时段：</div>
                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            {(s.pickupTimes ?? []).map((t) => (
                              <label className="check" key={t.label}>
                                <input
                                  type="checkbox"
                                  checked={(p.slots ?? []).includes(t.label)}
                                  onChange={(e) => {
                                    const cur = new Set(p.slots ?? []);
                                    if (e.target.checked) cur.add(t.label); else cur.delete(t.label);
                                    updateDraft(p.id, { slots: Array.from(cur) });
                                  }}
                                />
                                {t.label}
                              </label>
                            ))}
                          </div>
                        </div>
                        <div className="field"><label>规格选项（可视化编辑）</label><OptionEditor p={p} onChange={(o) => updateDraft(p.id, { options: o })} /></div>
                        <div className="field"><label>口味（逗号分隔）</label><input value={(p.flavors ?? []).join(',')} onChange={(e) => updateDraft(p.id, { flavors: e.target.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean) })} /></div>
                        <div className="field"><label>商品图片（本地上传）</label>
                          <input type="file" accept="image/*" disabled={uploading} onChange={(e) => uploadProductImage(p.id, e)} />
                          {p.image && <img src={`/api/file?id=${p.image}`} alt="商品图" style={{ width: 70, borderRadius: 8, marginTop: 6 }} />}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <label className="check"><input type="checkbox" checked={p.active} onChange={(e) => updateDraft(p.id, { active: e.target.checked })} />上架</label>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button className="btn small" disabled={busy} onClick={() => action({ action: 'product-save', product: p }, '商品已保存')}>保存</button>
                            <button className="btn small danger" disabled={busy} onClick={() => { if (window.confirm(`确定删除「${p.name || '新商品'}」吗？`)) action({ action: 'product-delete', id: p.id }, '已删除'); }}>删除</button>
                          </div>
                        </div>
                      </div>
                    ))}
                    <button className="btn ghost block" onClick={() => addProductDraft(g.key === '__none' ? '' : g.key)}>＋ 在该商家下新增商品</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'merchants' && (
        <div>
          <div className="card" style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="muted">每日上架状态会自动保存，可一键恢复前一天的上架/时段状态</span>
            <button className="btn small" disabled={busy} onClick={() => { if (window.confirm('确定用前一天的模板覆盖当前上架与时段状态吗？')) action({ action: 'restore-template' }, '已恢复昨日模板'); }}>恢复昨日模板</button>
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

      {tab === 'settings' && (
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
              <label>每行一个：名称 时间（如 早上 07:00）</label>
              <textarea value={pickupText} onChange={(e) => setPickupText(e.target.value)} />
            </div>
            <button className="btn small" disabled={busy} onClick={() => {
              const list = parsePickupTimes(pickupText);
              if (!list || list.length === 0) { setError('取餐时段格式不对：每行写「名称 时间」，例如：早上 07:00'); return; }
              saveSettings({ pickupTimes: list }, '取餐时段已保存');
            }}>保存取餐时段</button>
          </div>

          <div className="card" style={{ marginBottom: 10 }}>
            <b>取货点</b>
            <div className="field" style={{ marginTop: 8 }}><input value={s.pickupPoints.join('，')} onChange={(e) => setSettingsDraft({ ...s, pickupPoints: e.target.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean) })} /></div>
            <button className="btn small" disabled={busy} onClick={() => saveSettings({ pickupPoints: s.pickupPoints }, '取货点已保存')}>保存取货点</button>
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
              <div className="field"><label>基础费（元）</label><input type="number" step="0.1" value={s.morningFee?.base ?? 1} onChange={(e) => setSettingsDraft({ ...s, morningFee: { ...(s.morningFee ?? { included: 3, extra: 0.25 }), base: Number(e.target.value) } })} /></div>
              <div className="field"><label>包含件数</label><input type="number" value={s.morningFee?.included ?? 3} onChange={(e) => setSettingsDraft({ ...s, morningFee: { ...(s.morningFee ?? { base: 1, extra: 0.25 }), included: Number(e.target.value) } })} /></div>
            </div>
            <div className="field"><label>超出包含件数后每件加价（元）</label><input type="number" step="0.05" value={s.morningFee?.extra ?? 0.25} onChange={(e) => setSettingsDraft({ ...s, morningFee: { ...(s.morningFee ?? { base: 1, included: 3 }), extra: Number(e.target.value) } })} /></div>
            <div className="field"><label>中午/晚上 每件配送费（元）</label><input type="number" step="0.1" value={s.otherFeePerUnit ?? 0.8} onChange={(e) => setSettingsDraft({ ...s, otherFeePerUnit: Number(e.target.value) })} /></div>
            <button className="btn small" disabled={busy} onClick={() => saveSettings({ morningFee: s.morningFee ?? { base: 1, included: 3, extra: 0.25 }, otherFeePerUnit: s.otherFeePerUnit ?? 0.8 }, '配送费已保存')}>保存配送费</button>
          </div>

          <div className="card" style={{ marginBottom: 10 }}>
            <b>送货员注册问题</b>
            <div className="field" style={{ marginTop: 8 }}><textarea value={(s.riderQuestions ?? []).join('\n')} onChange={(e) => setSettingsDraft({ ...s, riderQuestions: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} /></div>
            <button className="btn small" disabled={busy} onClick={() => saveSettings({ riderQuestions: s.riderQuestions ?? [] }, '问题已保存')}>保存问题</button>
          </div>

          <div className="card">
            <label className="check" style={{ marginBottom: 10 }}><input type="checkbox" checked={s.paused} onChange={(e) => setSettingsDraft({ ...s, paused: e.target.checked })} />暂停接单</label>
            <button className="btn small" disabled={busy} onClick={() => saveSettings({ paused: s.paused }, s.paused ? '已暂停接单' : '已恢复接单')}>保存开关</button>
          </div>
        </div>
      )}

      {tab === 'audit' && (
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

      {tab === 'invite' && (
        <div className="card">
          <b>团长邀请链接</b>
          <p className="muted">把链接发给要注册团长的人，注册后需董事审核通过。</p>
          <button className="btn" disabled={busy} onClick={createInvite}>生成邀请链接</button>
          {inviteUrl && <div className="notice" style={{ marginTop: 10, wordBreak: 'break-all' }}>{inviteUrl}</div>}
          <div style={{ marginTop: 12 }}>
            {data.invites.map((inv) => (
              <div className="muted" key={inv.token} style={{ marginBottom: 4 }}>{inv.token} · {inv.used ? '已使用' : '未使用'} · {new Date(inv.createdAt).toLocaleString('zh-CN', { hour12: false })}</div>
            ))}
          </div>
        </div>
      )}

      {tab === 'logs' && data.isDirector && (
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
            <p className="muted" style={{ marginTop: 6 }}>删除未被订单、商品或设置引用的图片文件，释放数据库空间。</p>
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
  );
}
