'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Order, OrderStatus, Product, Settings } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/types';
import type { SummaryRow } from '@/lib/summary';

interface AdminData {
  products: Product[];
  orders: Order[];
  settings: Settings;
  summary: SummaryRow[];
  stats: { total: number; pending: number; paid: number; ready: number; completed: number; revenue: number };
  now: string;
}

type Tab = 'summary' | 'orders' | 'products' | 'settings';

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<Tab>('summary');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [productsDraft, setProductsDraft] = useState<Product[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<Settings | null>(null);

  async function load() {
    const res = await fetch('/api/admin/data', { cache: 'no-store' });
    if (res.status === 401) {
      setAuthed(false);
      return;
    }
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || '加载失败');
      setAuthed(true);
      return;
    }
    setData(d);
    setProductsDraft(d.products);
    setSettingsDraft(d.settings);
    setAuthed(true);
  }

  useEffect(() => {
    load();
  }, []);

  async function login() {
    setLoginError('');
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      setLoginError('口令不正确');
      return;
    }
    setPassword('');
    await load();
  }

  async function logout() {
    await fetch('/api/admin/logout', { method: 'POST' });
    setAuthed(false);
    setData(null);
  }

  async function action(payload: Record<string, unknown>) {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/admin/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || '操作失败');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败');
    } finally {
      setBusy(false);
    }
  }

  function setStatus(id: string, status: OrderStatus) {
    action({ action: 'order-status', id, status });
  }

  function updateDraft(id: string, patch: Partial<Product>) {
    setProductsDraft((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function addProductDraft() {
    setProductsDraft((list) => [
      ...list,
      {
        id: `p-new-${Date.now().toString(36)}`,
        name: '',
        category: '小吃',
        price: 0,
        spec: '',
        stock: 20,
        active: true,
        sort: 99,
        emoji: '🍽️',
      },
    ]);
  }

  if (authed === null) {
    return <div className="wrap wide"><div className="empty">加载中…</div></div>;
  }

  if (!authed) {
    return (
      <div className="wrap">
        <div className="topbar">
          <div className="brand">
            <div className="logo">🔐</div>
            <div>
              <h1>团长后台</h1>
              <p>输入口令进入</p>
            </div>
          </div>
          <div className="top-links">
            <Link href="/">返回菜单</Link>
          </div>
        </div>
        <div className="card">
          <div className="field">
            <label>后台口令</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="默认 admin123"
              onKeyDown={(e) => e.key === 'Enter' && login()}
            />
          </div>
          {loginError && <div className="error">{loginError}</div>}
          <button className="btn block" onClick={login}>
            进入后台
          </button>
          <p className="muted" style={{ marginTop: 10 }}>
            口令由环境变量 ADMIN_PASSWORD 设置，正式使用请修改默认值。
          </p>
        </div>
      </div>
    );
  }

  if (!data) {
    return <div className="wrap wide"><div className="empty">加载中…</div></div>;
  }

  const s = settingsDraft ?? data.settings;

  return (
    <div className="wrap wide">
      <div className="topbar">
        <div className="brand">
          <div className="logo">🧾</div>
          <div>
            <h1>团长后台</h1>
            <p>当前 {data.now} · 截单 {data.settings.cutoff}</p>
          </div>
        </div>
        <div className="top-links">
          <Link href="/">菜单</Link>
          <button onClick={logout}>退出</button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="stats">
        <div className="stat"><b>{data.stats.total}</b><span>有效订单</span></div>
        <div className="stat"><b>{data.stats.pending}</b><span>待付款</span></div>
        <div className="stat"><b>{data.stats.paid}</b><span>已付款</span></div>
        <div className="stat"><b>¥{data.stats.revenue}</b><span>营业额</span></div>
      </div>

      <div className="tabs-admin">
        <button className={tab === 'summary' ? 'active' : ''} onClick={() => setTab('summary')}>采购汇总</button>
        <button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>订单</button>
        <button className={tab === 'products' ? 'active' : ''} onClick={() => setTab('products')}>商品</button>
        <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>设置</button>
      </div>

      {tab === 'summary' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <b>今日采购清单</b>
            <a className="btn small ghost" href="/api/admin/export">导出 Excel(CSV)</a>
          </div>
          {data.summary.length === 0 ? (
            <div className="empty">还没有订单</div>
          ) : (
            <table className="table">
              <thead>
                <tr><th>商品</th><th>数量</th><th>金额</th><th>备注</th></tr>
              </thead>
              <tbody>
                {data.summary.map((r) => (
                  <tr key={r.productId}>
                    <td>{r.name}</td>
                    <td><b>{r.qty}</b></td>
                    <td>¥{r.amount}</td>
                    <td className="muted">{Array.from(new Set(r.notes)).join(' / ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="muted" style={{ marginTop: 10 }}>汇总不含已取消订单；备注按商品聚合。</p>
        </div>
      )}

      {tab === 'orders' && (
        <div>
          {data.orders.length === 0 && <div className="empty">还没有订单</div>}
          {data.orders.map((o) => (
            <div className="admin-order" key={o.id}>
              <div className="order-head">
                <span className="code">{o.code} · {o.name}（{o.className}）</span>
                <span className={`badge ${o.status}`}>{STATUS_LABEL[o.status]}</span>
              </div>
              <div className="order-meta">
                {o.pickupPoint}{o.phone ? ` · ${o.phone}` : ''} · {new Date(o.createdAt).toLocaleString('zh-CN', { hour12: false })}
                {o.note ? ` · 备注：${o.note}` : ''}
              </div>
              <div className="order-items">
                {o.items.map((it, i) => (
                  <div key={i}>
                    <span>{it.name} × {it.qty}{it.note ? `（${it.note}）` : ''}</span>
                    <span>¥{it.price * it.qty}</span>
                  </div>
                ))}
              </div>
              <div className="total-row" style={{ margin: '8px 0 0' }}>
                <span className="muted">合计</span><b>¥{o.total}</b>
              </div>
              <div className="admin-actions">
                {o.status !== 'paid' && o.status !== 'cancelled' && o.status !== 'completed' && (
                  <button className="btn small" disabled={busy} onClick={() => setStatus(o.id, 'paid')}>标记已付款</button>
                )}
                {o.status === 'paid' && (
                  <button className="btn small" disabled={busy} onClick={() => setStatus(o.id, 'ready')}>标记可取货</button>
                )}
                {o.status === 'ready' && (
                  <button className="btn small" disabled={busy} onClick={() => setStatus(o.id, 'completed')}>标记已取货</button>
                )}
                {o.status !== 'cancelled' && o.status !== 'completed' && (
                  <button className="btn small danger" disabled={busy} onClick={() => setStatus(o.id, 'cancelled')}>取消订单</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'products' && (
        <div>
          {productsDraft.map((p) => (
            <div className="product-edit" key={p.id}>
              <div className="row">
                <input value={p.name} placeholder="名称" onChange={(e) => updateDraft(p.id, { name: e.target.value })} />
                <input value={p.category} placeholder="分类" onChange={(e) => updateDraft(p.id, { category: e.target.value })} />
              </div>
              <div className="row">
                <input type="number" step="0.5" value={p.price} placeholder="价格" onChange={(e) => updateDraft(p.id, { price: Number(e.target.value) })} />
                <input type="number" value={p.stock} placeholder="库存" onChange={(e) => updateDraft(p.id, { stock: Number(e.target.value) })} />
              </div>
              <div className="row">
                <input value={p.spec ?? ''} placeholder="规格" onChange={(e) => updateDraft(p.id, { spec: e.target.value })} />
                <input value={p.emoji ?? ''} placeholder="图标" onChange={(e) => updateDraft(p.id, { emoji: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="check">
                  <input type="checkbox" checked={p.active} onChange={(e) => updateDraft(p.id, { active: e.target.checked })} />
                  上架
                </label>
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

      {tab === 'settings' && (
        <div className="card">
          <div className="row2">
            <div className="field">
              <label>截单时间（HH:MM）</label>
              <input value={s.cutoff} onChange={(e) => setSettingsDraft({ ...s, cutoff: e.target.value })} placeholder="11:30" />
            </div>
            <div className="field">
              <label>取货时间（HH:MM）</label>
              <input value={s.pickup} onChange={(e) => setSettingsDraft({ ...s, pickup: e.target.value })} placeholder="12:10" />
            </div>
          </div>
          <div className="field">
            <label>取货点（用逗号分隔）</label>
            <input
              value={s.pickupPoints.join('，')}
              onChange={(e) => setSettingsDraft({ ...s, pickupPoints: e.target.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean) })}
            />
          </div>
          <div className="field">
            <label>首页公告</label>
            <textarea value={s.announcement} onChange={(e) => setSettingsDraft({ ...s, announcement: e.target.value })} />
          </div>
          <div className="field">
            <label>收款码图片链接（选填）</label>
            <input value={s.qrUrl} onChange={(e) => setSettingsDraft({ ...s, qrUrl: e.target.value })} placeholder="https://…" />
          </div>
          <label className="check" style={{ marginBottom: 12 }}>
            <input type="checkbox" checked={s.paused} onChange={(e) => setSettingsDraft({ ...s, paused: e.target.checked })} />
            暂停接单
          </label>
          <button className="btn block" disabled={busy} onClick={() => action({ action: 'settings', settings: s })}>
            保存设置
          </button>
        </div>
      )}
    </div>
  );
}
