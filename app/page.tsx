'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Product, Settings } from '@/lib/types';
import { cartCount, cartTotal, loadCart, saveCart, type Cart } from '@/lib/cart';
import { isCutoffPassed } from '@/lib/time';

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [cart, setCart] = useState<Cart>({});
  const [cat, setCat] = useState('全部');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setCart(loadCart());
    Promise.all([
      fetch('/api/products').then((r) => r.json()),
      fetch('/api/settings').then((r) => r.json()),
    ])
      .then(([p, s]) => {
        setProducts(p.products ?? []);
        setSettings(s.settings ?? null);
      })
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => ['全部', ...Array.from(new Set(products.map((p) => p.category)))], [products]);
  const visible = useMemo(
    () => (cat === '全部' ? products : products.filter((p) => p.category === cat)),
    [products, cat],
  );

  const closed = !!settings && (settings.paused || isCutoffPassed(settings.cutoff));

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
          <Link href="/admin">团长</Link>
        </div>
      </div>

      {settings && (
        <div className={`notice ${closed ? 'closed' : ''}`}>
          {closed
            ? settings.paused
              ? '团长暂时关闭了下单，请稍后再来。'
              : `今日已截单（${settings.cutoff}），明天请早～`
            : settings.announcement || `今日 ${settings.cutoff} 截单，${settings.pickup} 取货。`}
        </div>
      )}

      {settings && (
        <div className="meta-row">
          <span className="meta-pill">⏰ 截单 {settings.cutoff}</span>
          <span className="meta-pill">📍 取货 {settings.pickup}</span>
          <span className="meta-pill">🏫 {settings.pickupPoints.join(' / ')}</span>
        </div>
      )}

      <div className="tabs">
        {categories.map((c) => (
          <button key={c} className={`tab ${cat === c ? 'active' : ''}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>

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
        <Link href="/admin">团长后台</Link>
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
