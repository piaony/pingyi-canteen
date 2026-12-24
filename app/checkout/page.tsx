'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Order, Product, Settings } from '@/lib/types';
import { loadCart, saveCart, type Cart } from '@/lib/cart';

export default function CheckoutPage() {
  const [cart, setCart] = useState<Cart>({});
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [pickupPoint, setPickupPoint] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<Order | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setCart(loadCart());
    Promise.all([
      fetch('/api/products').then((r) => r.json()),
      fetch('/api/settings').then((r) => r.json()),
    ])
      .then(([p, s]) => {
        setProducts(p.products ?? []);
        setSettings(s.settings ?? null);
        setPickupPoint(s.settings?.pickupPoints?.[0] ?? '');
      })
      .finally(() => setLoaded(true));
  }, []);

  const lines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => ({ product: products.find((p) => p.id === id), qty }))
        .filter((x): x is { product: Product; qty: number } => !!x.product),
    [cart, products],
  );
  const total = Math.round(lines.reduce((s, l) => s + l.product.price * l.qty, 0) * 100) / 100;

  function setQty(id: string, qty: number) {
    const next = { ...cart };
    if (qty <= 0) delete next[id];
    else next[id] = qty;
    setCart(next);
    saveCart(next);
  }

  async function submit() {
    setError('');
    if (lines.length === 0) return setError('购物车是空的');
    if (!name.trim()) return setError('请填写姓名');
    if (!className.trim()) return setError('请填写班级');
    if (!pickupPoint) return setError('请选择取货点');
    if (phone && !/^1\d{10}$/.test(phone)) return setError('手机号格式不正确（11 位）');
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          className,
          pickupPoint,
          phone,
          note,
          items: lines.map((l) => ({ productId: l.product.id, qty: l.qty, note: notes[l.product.id] || '' })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '下单失败');
      setDone(data.order as Order);
      window.localStorage.setItem('py_last_code', data.order.code);
      setCart({});
      saveCart({});
    } catch (e) {
      setError(e instanceof Error ? e.message : '下单失败，请重试');
    } finally {
      setSubmitting(false);
    }
  }

  function copyInfo() {
    if (!done) return;
    const text = [
      `订单号：${done.code}`,
      `姓名：${done.name}（${done.className}）`,
      `取货点：${done.pickupPoint}`,
      ...done.items.map((it) => `${it.name} × ${it.qty}${it.note ? `（${it.note}）` : ''}`),
      `合计：¥${done.total}`,
      `下单时间：${new Date(done.createdAt).toLocaleString('zh-CN', { hour12: false })}`,
    ].join('\n');
    navigator.clipboard?.writeText(text).then(
      () => alert('订单信息已复制，可以发给团长付款'),
      () => alert('复制失败，请手动截图'),
    );
  }

  if (done) {
    return (
      <div className="wrap">
        <div className="topbar">
          <div className="brand">
            <div className="logo">✅</div>
            <div>
              <h1>下单成功</h1>
              <p>凭订单号付款取货</p>
            </div>
          </div>
        </div>
        <div className="card success-box">
          <div className="muted">你的订单号</div>
          <div className="code">{done.code}</div>
          <div className="muted">合计 ¥{done.total}</div>
          <div className="order-meta" style={{ marginTop: 10 }}>
            {done.name} · {done.className}
            <br />
            取货点：{done.pickupPoint}
            {settings?.pickup ? ` · 取货时间 ${settings.pickup}` : ''}
          </div>
          {settings?.qrUrl ? (
            <img className="qr" src={settings.qrUrl} alt="收款码" />
          ) : (
            <div className="notice" style={{ marginTop: 14, textAlign: 'left' }}>
              请向团长出示订单号并付款，团长确认后状态会变为「已付款」。
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn ghost" style={{ flex: 1 }} onClick={copyInfo}>
              复制订单信息
            </button>
            <Link className="btn" style={{ flex: 1 }} href="/orders">
              查看订单
            </Link>
          </div>
        </div>
        <div className="footer-links">
          <Link href="/">返回菜单</Link>
        </div>
      </div>
    );
  }

  if (!loaded) {
    return <div className="wrap"><div className="empty">加载中…</div></div>;
  }

  if (lines.length === 0) {
    return (
      <div className="wrap">
        <div className="page-title">结算</div>
        <div className="empty">
          购物车是空的
          <div style={{ marginTop: 14 }}>
            <Link className="btn" href="/">去选商品</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <div className="page-title">确认订单</div>
      <p className="page-sub">
        截单 {settings?.cutoff} · 取货 {settings?.pickup}
      </p>

      <div className="card" style={{ marginBottom: 12 }}>
        {lines.map(({ product, qty }) => (
          <div className="line-item" key={product.id}>
            <div className="emoji">{product.emoji || '🍽️'}</div>
            <div className="name">
              {product.name}
              <small>
                ¥{product.price} × {qty}
              </small>
              <input
                className="note-input"
                placeholder="备注：少辣 / 去冰 / 加珍珠…"
                value={notes[product.id] || ''}
                onChange={(e) => setNotes({ ...notes, [product.id]: e.target.value })}
              />
            </div>
            <div className="stepper">
              <button onClick={() => setQty(product.id, qty - 1)}>−</button>
              <span className="qty">{qty}</span>
              <button className="plus" onClick={() => setQty(product.id, qty + 1)} disabled={qty >= product.stock}>
                +
              </button>
            </div>
          </div>
        ))}
        <div className="total-row">
          <span>合计</span>
          <b>¥{total}</b>
        </div>
      </div>

      <div className="card">
        <div className="row2">
          <div className="field">
            <label>姓名 *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="你的名字" maxLength={20} />
          </div>
          <div className="field">
            <label>班级 *</label>
            <input value={className} onChange={(e) => setClassName(e.target.value)} placeholder="如 高二(3)班" maxLength={20} />
          </div>
        </div>
        <div className="field">
          <label>取货点 *</label>
          <select value={pickupPoint} onChange={(e) => setPickupPoint(e.target.value)}>
            {(settings?.pickupPoints ?? []).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>手机号（选填，用于查订单）</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="11 位手机号" inputMode="numeric" maxLength={11} />
        </div>
        <div className="field">
          <label>订单备注（选填）</label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="如：放学后取、帮我留一份…" maxLength={100} />
        </div>
        {error && <div className="error">{error}</div>}
        <button className="btn block" onClick={submit} disabled={submitting}>
          {submitting ? '提交中…' : `提交订单 · ¥${total}`}
        </button>
      </div>

      <div className="footer-links">
        <Link href="/">返回菜单</Link>
      </div>
    </div>
  );
}
