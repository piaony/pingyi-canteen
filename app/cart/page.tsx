'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Merchant, Product } from '@/lib/types';
import { entryKey, entryPrice, loadCart, saveCart, type Cart, type CartEntry } from '@/lib/cart';
import BottomNav from '@/components/BottomNav';

interface EditState { key: string; product: Product; option: string; flavor: string; qty: number; }

export default function CartPage() {
  const [cart, setCart] = useState<Cart>({});
  const [products, setProducts] = useState<Product[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [edit, setEdit] = useState<EditState | null>(null);

  useEffect(() => {
    setCart(loadCart());
    Promise.all([
      fetch('/api/products').then((r) => r.json()),
      fetch('/api/merchants').then((r) => r.json()),
    ]).then(([p, m]) => { setProducts(p.products ?? []); setMerchants(m.merchants ?? []); }).finally(() => setLoaded(true));
  }, []);

  function update(next: Cart) { setCart(next); saveCart(next); }
  function setQty(key: string, qty: number) {
    const next = { ...cart };
    if (qty <= 0) delete next[key];
    else if (next[key]) next[key] = { ...next[key], qty };
    update(next);
  }
  function remove(key: string) { const next = { ...cart }; delete next[key]; update(next); }
  function clearAll() { if (window.confirm('确定清空购物车吗？')) update({}); }

  const groups = useMemo(() => {
    const map = new Map<string, { name: string; emoji: string; items: { key: string; e: CartEntry; product: Product; price: number }[] }>();
    for (const [key, e] of Object.entries(cart)) {
      const product = products.find((p) => p.id === e.productId);
      if (!product) continue;
      const mid = product.merchantId || '__none';
      if (!map.has(mid)) {
        const m = merchants.find((x) => x.id === mid);
        map.set(mid, { name: m?.name || '未归属商家', emoji: m?.emoji || '🏪', items: [] });
      }
      map.get(mid)!.items.push({ key, e, product, price: entryPrice(product, e.option) });
    }
    return Array.from(map.entries()).map(([mid, v]) => ({ mid, ...v }));
  }, [cart, products, merchants]);

  const total = groups.reduce((s, g) => s + g.items.reduce((a, it) => a + it.price * it.e.qty, 0), 0);
  const count = Object.values(cart).reduce((a, e) => a + e.qty, 0);

  function openEdit(key: string, product: Product, e: CartEntry) {
    setEdit({ key, product, option: e.option, flavor: e.flavor, qty: e.qty });
  }
  function confirmEdit() {
    if (!edit) return;
    const { key, product, option, flavor, qty } = edit;
    const newKey = entryKey(product.id, option, flavor);
    const next = { ...cart };
    delete next[key];
    next[newKey] = { productId: product.id, option, flavor, qty: (next[newKey]?.qty ?? 0) + qty };
    update(next);
    setEdit(null);
  }

  if (!loaded) return <div className="wrap"><div className="empty">加载中…</div><BottomNav /></div>;

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand"><div className="logo">🛒</div><div><h1>购物车</h1><p>共 {count} 件 · ¥{total}</p></div></div>
        <div className="top-links"><Link href="/">继续逛</Link></div>
      </div>

      {groups.length === 0 ? (
        <div className="empty">购物车是空的<div style={{ marginTop: 14 }}><Link className="btn" href="/">去选商品</Link></div></div>
      ) : (
        <>
          {groups.map((g) => (
            <div className="card" key={g.mid} style={{ marginBottom: 10 }}>
              <b>{g.emoji} {g.name}</b>
              {g.items.map(({ key, e, product, price }) => (
                <div className="line-item" key={key}>
                  <div className="emoji">{product.emoji || '🍽️'}</div>
                  <div className="name">
                    {product.name}
                    {(e.option || e.flavor) && <span className="muted">（{e.option}{e.option && e.flavor ? '/' : ''}{e.flavor}）</span>}
                    <small>¥{price} × {e.qty}</small>
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <button className="btn small gray" onClick={() => openEdit(key, product, e)}>改规格</button>
                      <button className="btn small danger" onClick={() => remove(key)}>删除</button>
                    </div>
                  </div>
                  <div className="stepper">
                    <button onClick={() => setQty(key, e.qty - 1)}>−</button>
                    <span className="qty">{e.qty}</span>
                    <button className="plus" onClick={() => setQty(key, e.qty + 1)} disabled={e.qty >= product.stock}>+</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn gray" onClick={clearAll}>清空购物车</button>
            <Link className="btn" style={{ flex: 1 }} href="/checkout/">去结算 ¥{total}</Link>
          </div>
          <p className="muted" style={{ marginTop: 8 }}>同一订单只能选一个取餐时段，不同商家会一起结算。</p>
        </>
      )}

      {edit && (
        <div className="modal-mask" onClick={() => setEdit(null)}>
          <div className="modal" onClick={(ev) => ev.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <b>修改规格</b>
              <button className="btn small gray" onClick={() => setEdit(null)}>×</button>
            </div>
            <div className="line-item" style={{ borderBottom: 'none' }}>
              <div className="emoji">{edit.product.emoji || '🍽️'}</div>
              <div className="name">{edit.product.name}</div>
            </div>
            {edit.product.options?.[0] && (
              <>
                <div className="muted" style={{ margin: '10px 0 6px' }}>{edit.product.options[0].name}</div>
                <div className="chips">
                  {edit.product.options[0].choices.map((c) => (
                    <button key={c.label} className={`chip ${edit.option === c.label ? 'active' : ''}`} onClick={() => setEdit({ ...edit, option: c.label })}>{c.label} ¥{c.price}</button>
                  ))}
                </div>
              </>
            )}
            {edit.product.flavors?.length ? (
              <>
                <div className="muted" style={{ margin: '10px 0 6px' }}>口味</div>
                <div className="chips grid2">
                  {edit.product.flavors.map((f) => (
                    <button key={f} className={`chip ${edit.flavor === f ? 'active' : ''}`} onClick={() => setEdit({ ...edit, flavor: f })}>{f}</button>
                  ))}
                </div>
              </>
            ) : null}
            <div style={{ marginTop: 12 }}>
              <button className="btn block" onClick={confirmEdit}>确定修改</button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
