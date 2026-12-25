'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Order } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/types';
import { entryKey, loadCart, saveCart } from '@/lib/cart';
import BottomNav from '@/components/BottomNav';

export default function OrdersPage() {
  const [q, setQ] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [rateDraft, setRateDraft] = useState<Record<string, { stars: number; comment: string }>>({});

  function reorder(o: Order) {
    const cart = loadCart();
    for (const it of o.items) {
      const key = entryKey(it.productId, it.option || '', it.flavor || '');
      cart[key] = { productId: it.productId, option: it.option || '', flavor: it.flavor || '', qty: (cart[key]?.qty ?? 0) + it.qty };
    }
    saveCart(cart);
    window.location.href = '/checkout/';
  }

  async function submitRating(o: Order) {
    const d = rateDraft[o.id] || { stars: 5, comment: '' };
    const res = await fetch('/api/orders/rate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: o.id, code: o.code, stars: d.stars || 5, comment: d.comment || '' }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { alert(data.error || '评价失败'); return; }
    setNotice('评价已提交，感谢反馈');
    await search(q);
  }

  async function search(key: string) {
    if (!key.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/orders?q=${encodeURIComponent(key.trim())}`);
      const data = await res.json();
      setOrders(data.orders ?? []);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const last = window.localStorage.getItem('py_last_code');
    if (last) {
      setQ(last);
      search(last);
    }
  }, []);

  useEffect(() => {
    if (!q.trim()) return;
    const t = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders?q=${encodeURIComponent(q.trim())}`);
        const data = await res.json();
        const next: Order[] = data.orders ?? [];
        setOrders((prev) => {
          const changed = prev.some((o) => next.find((n) => n.id === o.id && n.status !== o.status));
          if (changed) setNotice('订单状态有更新，请查看最新状态');
          return next;
        });
      } catch {}
    }, 20000);
    return () => clearInterval(t);
  }, [q]);

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand">
          <div className="logo">🔎</div>
          <div>
            <h1>我的订单</h1>
            <p>输入订单号或手机号查询</p>
          </div>
        </div>
        <div className="top-links">
          <Link href="/">返回菜单</Link>
        </div>
      </div>

      {notice && <div className="notice">{notice}</div>}
      {orders.some((o) => o.status === 'ready') && (
        <div className="notice">
          📢 商家通知：订单 {orders.filter((o) => o.status === 'ready').map((o) => o.code).join('、')} 已可取货，请尽快按订单上的取货点/取餐时段去取。
        </div>
      )}
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="field">
          <label>订单号 / 手机号</label>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="例如 123456"
            onKeyDown={(e) => e.key === 'Enter' && search(q)}
          />
        </div>
        <button className="btn block" onClick={() => search(q)} disabled={loading || !q.trim()}>
          {loading ? '查询中…' : '查询订单'}
        </button>
      </div>

      {searched && orders.length === 0 && <div className="empty">没有找到订单，请核对订单号或手机号</div>}

      {orders.map((o) => (
        <div className="card order-card" key={o.id}>
          <div className="order-head">
            <span className="code">订单号 {o.code}</span>
            <span className={`badge ${o.status}`}>{STATUS_LABEL[o.status]}</span>
          </div>
          <div className="order-meta">
            {o.name} · {o.className} · {o.pickupPoint}
            <br />
            {new Date(o.createdAt).toLocaleString('zh-CN', { hour12: false })}
          </div>
          <div className="order-items">
            {o.items.map((it, i) => (
              <div key={i}>
                <span>
                  {it.name} × {it.qty}
                  {it.note ? `（${it.note}）` : ''}
                </span>
                <span>¥{it.price * it.qty}</span>
              </div>
            ))}
          </div>
          <div className="total-row" style={{ margin: '8px 0 0' }}>
            <span className="muted">合计</span>
            <b>¥{o.total}</b>
          </div>
          <div className="admin-actions">
            <button className="btn small ghost" onClick={() => reorder(o)}>再来一单</button>
          </div>
          {o.status === 'completed' && !o.rating && (
            <div style={{ marginTop: 8 }}>
              <div className="muted" style={{ marginBottom: 4 }}>给这次服务打分：</div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`chip ${(rateDraft[o.id]?.stars ?? 5) === n ? 'active' : ''}`}
                    onClick={() => setRateDraft({ ...rateDraft, [o.id]: { stars: n, comment: rateDraft[o.id]?.comment || '' } })}
                  >
                    {n}★
                  </button>
                ))}
              </div>
              <input
                className="note-input"
                placeholder="说说感受（选填）"
                value={rateDraft[o.id]?.comment || ''}
                onChange={(e) => setRateDraft({ ...rateDraft, [o.id]: { stars: rateDraft[o.id]?.stars ?? 5, comment: e.target.value } })}
              />
              <button className="btn small" style={{ marginTop: 6 }} onClick={() => submitRating(o)}>提交评价</button>
            </div>
          )}
          {o.rating && <div className="muted" style={{ marginTop: 6 }}>我的评价：{'★'.repeat(o.rating.stars)}{'☆'.repeat(5 - o.rating.stars)} {o.rating.comment || ''}</div>}
        </div>
      ))}

      <BottomNav />
    </div>
  );
}
