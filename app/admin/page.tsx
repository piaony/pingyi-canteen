'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Merchant, Order, OrderStatus, Product, Settings } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/types';
import type { SummaryRow } from '@/lib/summary';
import { uploadImage } from '@/lib/upload';

interface RiderInfo { id: string; username: string; name: string; status: string; phone?: string; className?: string; answers?: string[]; }
interface InviteInfo { token: string; used: boolean; createdAt: string; }
interface AdminData {
  user: { id: string; role: string; username: string; name: string };
  products: Product[];
  merchants: Merchant[];
  orders: Order[];
  settings: Settings;
  summary: SummaryRow[];
  stats: { total: number; pending: number; paid: number; ready: number; completed: number; revenue: number };
  now: string;
  pendingLeaders: RiderInfo[];
  pendingRiders: RiderInfo[];
  riders: RiderInfo[];
  invites: InviteInfo[];
  isDirector: boolean;
}
type Tab = 'summary' | 'orders' | 'products' | 'merchants' | 'settings' | 'audit' | 'invite';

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

function parseOptions(text: string) {
  const t = text.trim();
  if (!t) return [];
  const idx = t.indexOf(':');
  if (idx < 0) return [];
  const name = t.slice(0, idx).trim();
  const choices = t.slice(idx + 1).split(',').map((x) => {
    const [label, price] = x.split('=');
    return { label: (label || '').trim(), price: Math.max(0, Number(price) || 0) };
  }).filter((c) => c.label);
  return name && choices.length ? [{ name, choices }] : [];
}

function optionsToText(p: Product) {
  const o = p.options?.[0];
  return o ? `${o.name}:` + o.choices.map((c) => `${c.label}=${c.price}`).join(',') : '';
}

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<Tab>('summary');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [productsDraft, setProductsDraft] = useState<Product[]>([]);
  const [merchantsDraft, setMerchantsDraft] = useState<Merchant[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<Settings | null>(null);
  const [inviteUrl, setInviteUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [pickupText, setPickupText] = useState('');

  async function load() {
    const res = await fetch('/api/admin/data', { cache: 'no-store' });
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
  useEffect(() => { load(); }, []);

  async function login() {
    setLoginError('');
    const res = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setLoginError(d.error || '登录失败'); return; }
    if (!['leader', 'director'].includes(d.user?.role)) { setLoginError('该账号不是团长或董事'); return; }
    setPassword('');
    await load();
  }
  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthed(false); setData(null);
  }
  async function action(payload: Record<string, unknown>) {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/admin/action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || '操作失败');
      setMsg('已保存');
      await load();
      setTimeout(() => setMsg(''), 2000);
    } catch (e) { setError(e instanceof Error ? e.message : '操作失败'); }
    finally { setBusy(false); }
  }
  function setStatus(id: string, status: OrderStatus) { action({ action: 'order-status', id, status }); }
  function updateDraft(id: string, patch: Partial<Product>) {
    setProductsDraft((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }
  function addProductDraft() {
    setProductsDraft((list) => [...list, { id: `p-new-${Date.now().toString(36)}`, name: '', category: '小吃', price: 0, spec: '', stock: 20, active: true, sort: 99, emoji: '🍽️' }]);
  }

  async function uploadQr(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f || !settingsDraft) return;
    setUploading(true); setError('');
    try { const id = await uploadImage(f); setSettingsDraft({ ...settingsDraft, qrFileId: id }); }
    catch (err) { setError(err instanceof Error ? err.message : '上传失败'); }
    finally { setUploading(false); }
  }
  async function uploadCashProof(orderId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setUploading(true); setError('');
    try { const id = await uploadImage(f); await action({ action: 'order-cash-proof', id: orderId, fileId: id }); }
    catch (err) { setError(err instanceof Error ? err.message : '上传失败'); }
    finally { setUploading(false); }
  }
  async function createInvite() {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/invite', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || '生成失败');
      setInviteUrl(d.url);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : '生成失败'); }
    finally { setBusy(false); }
  }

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
      </div>

      {tab === 'summary' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <b>今日采购清单</b><a className="btn small ghost" href="/api/admin/export">导出 CSV</a>
          </div>
          {data.summary.length === 0 ? <div className="empty">还没有订单</div> : (
            <table className="table">
              <thead><tr><th>商品</th><th>数量</th><th>金额</th><th>备注</th></tr></thead>
              <tbody>{data.summary.map((r) => <tr key={r.productId}><td>{r.name}</td><td><b>{r.qty}</b></td><td>¥{r.amount}</td><td className="muted">{Array.from(new Set(r.notes)).join(' / ')}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div>
          {data.orders.length === 0 && <div className="empty">还没有订单</div>}
          {data.orders.map((o) => (
            <div className="admin-order" key={o.id}>
              <div className="order-head"><span className="code">{o.code} · {o.name}（{o.className}）</span><span className={`badge ${o.status}`}>{STATUS_LABEL[o.status]}</span></div>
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
          {productsDraft.map((p) => (
            <div className="product-edit" key={p.id}>
              <div className="row"><input value={p.name} placeholder="名称" onChange={(e) => updateDraft(p.id, { name: e.target.value })} /><input value={p.category} placeholder="分类" onChange={(e) => updateDraft(p.id, { category: e.target.value })} /></div>
              <div className="row"><input type="number" step="0.5" value={p.price} placeholder="价格" onChange={(e) => updateDraft(p.id, { price: Number(e.target.value) })} /><input type="number" value={p.stock} placeholder="库存" onChange={(e) => updateDraft(p.id, { stock: Number(e.target.value) })} /></div>
              <div className="row"><input value={p.spec ?? ''} placeholder="规格" onChange={(e) => updateDraft(p.id, { spec: e.target.value })} /><input value={p.emoji ?? ''} placeholder="图标" onChange={(e) => updateDraft(p.id, { emoji: e.target.value })} /></div>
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
              <div className="field"><label>规格选项（格式：份量:中份=15,大份=20）</label>
                <input value={optionsToText(p)} onChange={(e) => updateDraft(p.id, { options: parseOptions(e.target.value) })} />
              </div>
              <div className="field"><label>口味（逗号分隔）</label>
                <input value={(p.flavors ?? []).join(',')} onChange={(e) => updateDraft(p.id, { flavors: e.target.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean) })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="check"><input type="checkbox" checked={p.active} onChange={(e) => updateDraft(p.id, { active: e.target.checked })} />上架</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn small" disabled={busy} onClick={() => action({ action: 'product-save', product: p })}>保存</button>
                  <button className="btn small danger" disabled={busy} onClick={() => action({ action: 'product-delete', id: p.id })}>删除</button>
                </div>
              </div>
            </div>
          ))}
          <button className="btn ghost block" onClick={addProductDraft}>＋ 新增商品</button>
        </div>
      )}

      {tab === 'merchants' && (
        <div>
          {merchantsDraft.map((m, idx) => (
            <div className="product-edit" key={m.id}>
              <div className="row">
                <input value={m.name} placeholder="商家名称" onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, name: e.target.value } : x))} />
                <input value={m.emoji ?? ''} placeholder="图标" onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, emoji: e.target.value } : x))} />
              </div>
              <div className="row">
                <input value={m.desc ?? ''} placeholder="简介" onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, desc: e.target.value } : x))} />
                <input type="number" value={m.sort ?? idx + 1} placeholder="排序" onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, sort: Number(e.target.value) } : x))} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="check"><input type="checkbox" checked={m.active} onChange={(e) => setMerchantsDraft((l) => l.map((x) => x.id === m.id ? { ...x, active: e.target.checked } : x))} />营业中</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn small" disabled={busy} onClick={() => action({ action: 'merchant-save', merchant: m })}>保存</button>
                  <button className="btn small danger" disabled={busy} onClick={() => action({ action: 'merchant-delete', id: m.id })}>删除</button>
                </div>
              </div>
            </div>
          ))}
          <button className="btn ghost block" onClick={() => setMerchantsDraft((l) => [...l, { id: `m-new-${Date.now().toString(36)}`, name: '', emoji: '🏪', desc: '', active: true, sort: l.length + 1 }])}>＋ 新增商家</button>
        </div>
      )}

      {tab === 'settings' && (
        <div className="card">
          <div className="field"><label>取货点（用逗号分隔）</label><input value={s.pickupPoints.join('，')} onChange={(e) => setSettingsDraft({ ...s, pickupPoints: e.target.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean) })} /></div>
          <div className="field">
            <label>取餐时段（每行一个：名称 时间，如 午餐 12:10）</label>
            <textarea value={pickupText} onChange={(e) => setPickupText(e.target.value)} />
          </div>
          <div className="field">
            <label>总分类（用逗号分隔）</label>
            <input value={(s.categories ?? []).join('，')} onChange={(e) => setSettingsDraft({ ...s, categories: e.target.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean) })} />
          </div>
          <div className="field"><label>首页公告（学生打开即显示）</label><textarea value={s.announcement} onChange={(e) => setSettingsDraft({ ...s, announcement: e.target.value })} /></div>
          <div className="field"><label>送货小费（元/单，固定）</label><input type="number" step="0.5" value={s.deliveryFee ?? 0} onChange={(e) => setSettingsDraft({ ...s, deliveryFee: Number(e.target.value) })} /></div>
          <div className="field"><label>送货员注册问题（每行一个问题）</label><textarea value={(s.riderQuestions ?? []).join('\n')} onChange={(e) => setSettingsDraft({ ...s, riderQuestions: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} /></div>
          <div className="field">
            <label>商家收款码（本地上传）</label>
            <input type="file" accept="image/*" disabled={uploading} onChange={uploadQr} />
            {s.qrFileId && <img src={`/api/file?id=${s.qrFileId}`} alt="收款码预览" style={{ width: 120, borderRadius: 10, marginTop: 8 }} />}
          </div>
          <label className="check" style={{ marginBottom: 12 }}><input type="checkbox" checked={s.paused} onChange={(e) => setSettingsDraft({ ...s, paused: e.target.checked })} />暂停接单</label>
          <button
            className="btn block"
            disabled={busy || uploading}
            onClick={() => {
              const list = parsePickupTimes(pickupText);
              if (!list || list.length === 0) {
                setError('取餐时段格式不对：每行写「名称 时间」，例如：早上 07:00');
                return;
              }
              action({ action: 'settings', settings: { ...s, pickupTimes: list } });
            }}
          >
            保存设置
          </button>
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
                    <button className="btn small" disabled={busy} onClick={() => action({ action: 'approve-user', userId: u.id })}>通过</button>
                    <button className="btn small danger" disabled={busy} onClick={() => action({ action: 'reject-user', userId: u.id })}>拒绝</button>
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
                  <button className="btn small" disabled={busy} onClick={() => action({ action: 'approve-user', userId: u.id })}>通过</button>
                  <button className="btn small danger" disabled={busy} onClick={() => action({ action: 'reject-user', userId: u.id })}>拒绝</button>
                </div>
              </div>
            ))}
            {data.riders.length > 0 && <><div className="muted" style={{ marginTop: 12 }}>已通过送货员：{data.riders.map((r) => r.name || r.username).join('、')}</div></>}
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
              <div className="muted" key={inv.token} style={{ marginBottom: 4 }}>
                {inv.token} · {inv.used ? '已使用' : '未使用'} · {new Date(inv.createdAt).toLocaleString('zh-CN', { hour12: false })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
