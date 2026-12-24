'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Merchant, Product, Settings } from '@/lib/types';
import { cartCount, entryKey, entryPrice, loadCart, saveCart, type Cart } from '@/lib/cart';

interface ModalState {
  product: Product;
  option: string;
  flavor: string;
  qty: number;
}

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [cart, setCart] = useState<Cart>({});
  const [slot, setSlot] = useState('');
  const [merchantId, setMerchantId] = useState('all');
  const [cat, setCat] = useState('全部');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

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
        setSlot(s.settings?.pickupTimes?.[0]?.label ?? '');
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
  const visible = useMemo(() => {
    const base = cat === '全部' ? merchantProducts : merchantProducts.filter((p) => p.category === cat);
    const q = search.trim().toLowerCase();
    return q ? base.filter((p) => p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q)) : base;
  }, [merchantProducts, cat, search]);

  const closed = !!settings && settings.paused;

  const nextSlot = useMemo(() => {
    if (!settings?.pickupTimes?.length) return null;
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const cur = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) * 60 + Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    const sorted = [...settings.pickupTimes]
      .map((t) => { const [h, m] = t.time.split(':').map(Number); return { ...t, mins: h * 60 + m }; })
      .sort((a, b) => a.mins - b.mins);
    const next = sorted.find((t) => t.mins > cur);
    const target = next ?? sorted[0];
    const diff = next ? target.mins - cur : 24 * 60 - cur + target.mins;
    return { label: target.label, time: target.time, tomorrow: !next, diff };
  }, [settings, tick]);

  function updateCart(next: Cart) {
    setCart(next);
    saveCart(next);
  }

  function addEntry(product: Product, option: string, flavor: string, qty: number) {
    const key = entryKey(product.id, option, flavor);
    const prev = cart[key]?.qty ?? 0;
    const nextQty = Math.min(product.stock, prev + qty);
    if (nextQty <= 0) return;
    updateCart({ ...cart, [key]: { productId: product.id, option, flavor, qty: nextQty } });
  }

  function changeQty(product: Product, option: string, flavor: string, delta: number) {
    const key = entryKey(product.id, option, flavor);
    const nextQty = Math.max(0, Math.min(product.stock, (cart[key]?.qty ?? 0) + delta));
    const next = { ...cart };
    if (nextQty === 0) delete next[key];
    else next[key] = { productId: product.id, option, flavor, qty: nextQty };
    updateCart(next);
  }

  function openModal(p: Product) {
    setModal({
      product: p,
      option: p.options?.[0]?.choices?.[0]?.label ?? '',
      flavor: p.flavors?.[0] ?? '',
      qty: 1,
    });
  }

  function confirmModal() {
    if (!modal) return;
    addEntry(modal.product, modal.option, modal.flavor, modal.qty);
    setModal(null);
  }

  const count = cartCount(cart);
  const total = Object.values(cart).reduce(
    (s, e) => s + entryPrice(products.find((p) => p.id === e.productId), e.option) * e.qty,
    0,
  );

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
          {closed ? '团长暂时关闭了下单，请稍后再来。' : settings.announcement || '随时可下单，选择取餐时间即可。'}
        </div>
      )}

      {settings?.announcementImage && (
        <img src={`/api/file?id=${settings.announcementImage}`} alt="公告图片" style={{ width: '100%', borderRadius: 12, marginBottom: 10, border: '1px solid var(--line)' }} />
      )}
      {settings && (
        <div className="meta-row">
          {nextSlot && (
            <span className="meta-pill">⏳ {nextSlot.tomorrow ? '明天 ' : ''}{nextSlot.label} {nextSlot.time} · 还有 {Math.floor(nextSlot.diff / 60)} 小时 {nextSlot.diff % 60} 分</span>
          )}
          {(settings.pickupTimes ?? []).map((t) => (
            <span className="meta-pill" key={t.label + t.time}>🕐 {t.label} {t.time}</span>
          ))}
          <span className="meta-pill">🏫 {settings.pickupPoints.join(' / ')}</span>
        </div>
      )}

      <div className="field" style={{ marginBottom: 8 }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜索商品，如 奶茶 / 炒酸奶 / 三明治" />
      </div>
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
            const hasOptions = !!p.options?.length || !!p.flavors?.length;
            const simpleKey = entryKey(p.id, '', '');
            const qty = cart[simpleKey]?.qty ?? 0;
            const soldOut = p.stock <= 0;
            const minPrice = p.options?.length ? Math.min(...p.options[0].choices.map((c) => c.price)) : p.price;
            return (
              <div className={`card product ${soldOut ? 'out' : ''}`} key={p.id}>
                {p.image ? <img src={`/api/file?id=${p.image}`} alt={p.name} style={{ width: '100%', height: 84, objectFit: 'cover', borderRadius: 10 }} /> : <div className="emoji">{p.emoji || '🍽️'}</div>}
                <h3>{p.name}</h3>
                <div className="spec">{p.spec || (p.flavors?.length ? `可选口味 ${p.flavors.length} 种` : '')}</div>
                <div className="stock">{soldOut ? '已售罄' : `剩 ${p.stock} 份`}</div>
                <div className="bottom">
                  <span className="price">
                    ¥{minPrice}
                    <small> {hasOptions ? '起' : '/份'}</small>
                  </span>
                  {hasOptions ? (
                    <button className="btn small" disabled={closed || soldOut} onClick={() => openModal(p)}>选规格</button>
                  ) : (
                    <div className="stepper">
                      {qty > 0 && <button onClick={() => changeQty(p, '', '', -1)} disabled={closed}>−</button>}
                      {qty > 0 && <span className="qty">{qty}</span>}
                      <button className="plus" onClick={() => changeQty(p, '', '', 1)} disabled={closed || soldOut || qty >= p.stock}>+</button>
                    </div>
                  )}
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
            <Link className="btn" href="/checkout">去结算</Link>
          </div>
        </div>
      )}

      {modal && (
        <div className="modal-mask" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <b>选择商品规格</b>
              <button className="btn small gray" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="line-item" style={{ borderBottom: 'none' }}>
              <div className="emoji">{modal.product.emoji || '🍽️'}</div>
              <div className="name">
                {modal.product.name}
                <small>¥{modal.option ? entryPrice(modal.product, modal.option) : modal.product.price}</small>
              </div>
            </div>
            {modal.product.options?.[0] && (
              <>
                <div className="muted" style={{ margin: '10px 0 6px' }}>{modal.product.options[0].name}</div>
                <div className="chips">
                  {modal.product.options[0].choices.map((c) => (
                    <button
                      key={c.label}
                      className={`chip ${modal.option === c.label ? 'active' : ''}`}
                      onClick={() => setModal({ ...modal, option: c.label })}
                    >
                      {c.label} ¥{c.price}
                    </button>
                  ))}
                </div>
              </>
            )}
            {modal.product.flavors?.length ? (
              <>
                <div className="muted" style={{ margin: '10px 0 6px' }}>口味</div>
                <div className="chips">
                  {modal.product.flavors.map((f) => (
                    <button
                      key={f}
                      className={`chip ${modal.flavor === f ? 'active' : ''}`}
                      onClick={() => setModal({ ...modal, flavor: f })}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}>
              <div className="stepper">
                <button onClick={() => setModal({ ...modal, qty: Math.max(1, modal.qty - 1) })}>−</button>
                <span className="qty">{modal.qty}</span>
                <button className="plus" onClick={() => setModal({ ...modal, qty: Math.min(modal.product.stock, modal.qty + 1) })}>+</button>
              </div>
              <button className="btn" onClick={confirmModal}>确定</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
