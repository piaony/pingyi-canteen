'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Merchant, Product, Settings } from '@/lib/types';
import { cartCount, cartTotal, loadCart, saveCart, type Cart } from '@/lib/cart';
import { isCutoffPassed } from '@/lib/time';

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [cart, setCart] = useState<Cart>({});
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [slot, setSlot] = useState('');
  const [merchantId, setMerchantId] = useState('all');
  const [cat, setCat] = useState('全部');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setCart(loadCart());
    Promise.all([
      fetch('/api/products').then((r) => r.json()),
      fetch('/api/settings').then((r) => r.json()),
      fetch('/api/merchants').then((r) => r.json()),
    ])
      .then(([p, s, m]) => {
        setProducts(p.products ?? []);
        setSettings(s.settings ?? null);
        setMerchants(m.merchants ?? []);
        setSlot((s.settings?.pickupTimes?.[0]?.label) ?? '');
      })
      .finally(() => setLoading(false));
  }, []);

  const slotLabels = useMemo(() => (settings?.pickupTimes ?? []).map((t) => t.label), [settings]);
  const slotProducts = useMemo(
    () => (slot ? products.filter((p) => (p.slots ?? []).includes(slot)) : products),
    [products, slot],
  );
  const merchantProducts = useMemo(
    () => (merchantId === 'all' ? slotProducts : slotProducts.filter((p) => p.merchantId === merchantId)),
    [slotProducts, merchantId],
  );
  const categories = useMemo(
    () => ['全部', ...Array.from(new Set(merchantProducts.map((p) => p.category)))],
    [merchantProducts],
  );
  const visible = useMemo(
    () => (cat === '全部' ? merchantProducts : merchantProducts.filter((p) => p.category === cat)),
    [merchantProducts, cat],
  );

  const closed = !!settings && settings.paused;

  function updateCart(next: Cart) {
    setCart(next);
    saveCart(next);
  }

  function change(id: string, delta: number) {
    const product = products.find((p) => p.id === id);
    if (!product) return;
    const current = cart[id] ?? 0;
    const nextQty = Math.max(0, Math.min(product.stock, current + delta));
    const next = { ...cart };
    if (nextQty === 0) delete next[id];
    else next[id] = nextQty;
    updateCart(next);
  }

  const count = cartCount(cart);
  const total = cartTotal(cart, (id) => products.find((p) => p.id === id)?.price ?? 0);

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand">
          <div className="logo">🍱</div>
          <div>
            <h1>平邑一中 · 代购下单</h1>
            <p>糖葫芦 · 麻辣烫 · 奶茶 · 小吃</p>
          </div>
        </div>
        <div className="top-links">
          <Link href="/orders">我的订单</Link>
        </div>
      </div>

      {settings && (
        <div className={`notice ${closed ? 'closed' : ''}`}>
          {closed
            ? '团长暂时关闭了下单，请稍后再来。'
            : settings.announcement || '随时可下单，选择取餐时间即可。'}
        </div>
      )}

      {settings && (
        <div className="meta-row">
          {(settings.pickupTimes ?? []).map((t) => (
            <span className="meta-pill" key={t.label + t.time}>🕐 {t.label} {t.time}</span>
          ))}
          <span className="meta-pill">🏫 {settings.pickupPoints.join(' / ')}</span>
        </div>
      )}

      <div className="tabs">
        {slotLabels.map((label) => (
          <button
            key={label}
            className={`tab ${slot === label ? 'active' : ''}`}
            onClick={() => { setSlot(label); setMerchantId('all'); setCat('全部'); }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="tabs" style={{ paddingTop: 0 }}>
        <button className={`tab ${merchantId === 'all' ? 'active' : ''}`} onClick={() => { setMerchantId('all'); setCat('全部'); }}>全部商家</button>
        {merchants.map((m) => (
          <button
            key={m.id}
            className={`tab ${merchantId === m.id ? 'active' : ''}`}
            onClick={() => { setMerchantId(m.id); setCat('全部'); }}
          >
            {m.emoji || '🏪'} {m.name}
          </button>
        ))}
      </div>
      {categories.length > 1 && (
        <div className="tabs" style={{ paddingTop: 0 }}>
          {categories.map((c) => (
            <button key={c} className={`tab ${cat === c ? 'active' : ''}`} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="empty">加载菜单中…</div>
      ) : visible.length === 0 ? (
        <div className="empty">暂时没有商品</div>
      ) : (
        <div className="grid">
          {visible.map((p) => {
            const qty = cart[p.id] ?? 0;
            const soldOut = p.stock <= 0;
            return (
              <div className={`card product ${soldOut ? 'out' : ''}`} key={p.id}>
                <div className="emoji">{p.emoji || '🍽️'}</div>
                <h3>{p.name}</h3>
                <div className="spec">{p.spec || ''}</div>
                <div className="stock">{soldOut ? '已售罄' : `剩 ${p.stock} 份`}</div>
                <div className="bottom">
                  <span className="price">
                    ¥{p.price}
                    <small> /份</small>
                  </span>
                  <div className="stepper">
                    {qty > 0 && (
                      <button onClick={() => change(p.id, -1)} disabled={closed}>
                        −
                      </button>
                    )}
                    {qty > 0 && <span className="qty">{qty}</span>}
                    <button
                      className="plus"
                      onClick={() => change(p.id, 1)}
                      disabled={closed || soldOut || qty >= p.stock}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="footer-links">
        <Link href="/orders">查订单</Link>
        <Link href="/rider/">注册送货员</Link>
      </div>

      {count > 0 && (
        <div className="cartbar">
          <div className="cartbar-inner">
            <div className="info">
              已选 {count} 件
              <b>¥{total}</b>
            </div>
            <Link className="btn" href="/checkout">
              去结算
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
