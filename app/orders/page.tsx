'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Order } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/types';

export default function OrdersPage() {
  const [q, setQ] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');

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
        </div>
      ))}

      <div className="footer-links">
        <Link href="/">返回菜单</Link>
      </div>
    </div>
  );
}
