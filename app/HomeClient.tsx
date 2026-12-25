'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Merchant, Product, Settings } from '@/lib/types';
import { cartCount, entryKey, entryPrice, loadCart, saveCart, type Cart } from '@/lib/cart';
import dynamic from 'next/dynamic';
const BottomNav = dynamic(() => import('@/components/BottomNav'), { ssr: false });

interface ModalState { product: Product; option: string; flavor: string; qty: number; }
export interface Snapshot {
  products: Product[];
  settings: Settings | null;
  merchants: Merchant[];
  sales: Record<string, number>;
}
interface MyItem { productId: string; option: string; flavor: string; }

export default function HomeClient({ initial }: { initial: Snapshot | null }) {
  const [products, setProducts] = useState<Product[]>(initial?.products ?? []);
  const [settings, setSettings] = useState<Settings | null>(initial?.settings ?? null);
  const [merchants, setMerchants] = useState<Merchant[]>(initial?.merchants ?? []);
  const [sales, setSales] = useState<Record<string, number>>(initial?.sales ?? {});
  const [cart, setCart] = useState<Cart>({});
  const [slot, setSlot] = useState(initial?.settings?.pickupTimes?.[0]?.label ?? '');
  const [view, setView] = useState<'merchant' | 'category'>('merchant');
  const [merchantId, setMerchantId] = useState('');
  const [category, setCategory] = useState('全部');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('default');
  const [inStock, setInStock] = useState(false);
  const [myItems, setMyItems] = useState<MyItem[]>([]);
  const [loading, setLoading] = useState(!initial);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [flavorQuery, setFlavorQuery] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [readyCount, setReadyCount] = useState(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setCart(loadCart());
    try { setMyItems(JSON.parse(window.localStorage.getItem('py_my_items') || '[]')); } catch {}
    try {
      const codes: string[] = JSON.parse(window.localStorage.getItem('py_my_codes') || '[]');
      if (codes.length) {
        fetch(`/api/my-orders?codes=${encodeURIComponent(codes.slice(-10).join(','))}`)
          .then((r) => r.json())
          .then((d) => setReadyCount((d.orders || []).filter((o: { status: string }) => o.status === 'ready').length))
          .catch(() => {});
      }
    } catch {}
    fetch('/api/bootstrap')
      .then((r) => r.json())
      .then((d) => {
        if (d.products) {
          setProducts(d.products);
          setSettings(d.settings ?? null);
          setMerchants(d.merchants ?? []);
          setSales(d.sales ?? {});
          setSlot((prev) => prev || d.settings?.pickupTimes?.[0]?.label || '');
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const slotLabels = useMemo(() => (settings?.pickupTimes ?? []).map((t) => t.label), [settings]);
  const merchantName = (id?: string) => merchants.find((m) => m.id === id)?.name || '';

  const slotProducts = useMemo(
    () => (slot ? products.filter((p) => (p.slots ?? []).includes(slot)) : products),
    [products, slot],
  );
  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return slotProducts;
    return slotProducts.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (p.flavors || []).some((f) => f.toLowerCase().includes(q)) ||
      merchantName(p.merchantId).toLowerCase().includes(q),
    );
  }, [slotProducts, search, merchants]);

  const merchantsShown = useMemo(
    () => merchants.filter((m) => searched.some((p) => p.merchantId === m.id)),
    [merchants, searched],
  );
  const categories = useMemo(
    () => ['全部', ...Array.from(new Set(searched.map((p) => p.category)))],
    [searched],
  );
  const listProducts = useMemo(() => {
    let list = searched;
    if (view === 'merchant' && merchantId) list = list.filter((p) => p.merchantId === merchantId);
    if (category !== '全部') list = list.filter((p) => p.category === category);
    if (inStock) list = list.filter((p) => p.stock > 0);
    if (sort === 'sales') list = [...list].sort((a, b) => (sales[b.id] || 0) - (sales[a.id] || 0));
    if (sort === 'price') list = [...list].sort((a, b) => (a.options?.length ? Math.min(...a.options[0].choices.map((c) => c.price)) : a.price) - (b.options?.length ? Math.min(...b.options[0].choices.map((c) => c.price)) : b.price));
    return list;
  }, [searched, view, merchantId, category, inStock, sort, sales]);

  const hot = useMemo(
    () =>
      Object.entries(sales)
        .map(([id, qty]) => ({ product: slotProducts.find((p) => p.id === id), qty }))
        .filter((x): x is { product: Product; qty: number } => !!x.product)
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 6),
    [sales, slotProducts],
  );
  const myProducts = useMemo(
    () =>
      myItems
        .map((it) => ({ it, product: slotProducts.find((p) => p.id === it.productId) }))
        .filter((x): x is { it: MyItem; product: Product } => !!x.product),
    [myItems, slotProducts],
  );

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

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((m) => (m === msg ? '' : m)), 1500);
  }
  const hotIds = useMemo(() => new Set(Object.entries(sales).filter(([, q]) => q > 0).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => id)), [sales]);
  const CAT_EMOJI: Record<string, string> = { 炒酸奶: '🍧', 酸奶罐罐: '🥛', 馄饨: '🥟', 麻辣烫: '🍜', 三明治: '🥪', 麻糍: '🍡', 焗饭系列: '🍚', 披萨系列: '🍕', 拌饭系列: '🍚', 塞牙缝系列: '🍟', 另外加料: '➕', 招牌简餐: '🍱', 进店必点: '🔥', 招牌推荐: '⭐', 轻乳鲜茶: '🍵', 水果鲜茶: '🍋', 风味果奶: '🥛', 噗呲气泡: '🫧' };
  const catEmoji = (c: string) => CAT_EMOJI[c] || '🍴';

  function updateCart(next: Cart) { setCart(next); saveCart(next); }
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
  function openModal(p: Product, option = '', flavor = '') {
    setFlavorQuery('');
    setModal({
      product: p,
      option: option || p.options?.[0]?.choices?.[0]?.label || '',
      flavor: flavor || p.flavors?.[0] || '',
      qty: 1,
    });
  }
  function confirmModal() {
    if (!modal) return;
    addEntry(modal.product, modal.option, modal.flavor, modal.qty);
    setModal(null);
    showToast('已加入购物车');
  }

  const count = cartCount(cart);
  const total = Object.values(cart).reduce(
    (s, e) => s + entryPrice(products.find((p) => p.id === e.productId), e.option) * e.qty,
    0,
  );
  const modalPrice = modal ? (modal.option ? entryPrice(modal.product, modal.option) : modal.product.price) : 0;

  function ProductCard({ p }: { p: Product }) {
    const hasOptions = !!p.options?.length || !!p.flavors?.length;
    const simpleKey = entryKey(p.id, '', '');
    const qty = cart[simpleKey]?.qty ?? 0;
    const soldOut = p.stock <= 0;
    const minPrice = p.options?.length ? Math.min(...p.options[0].choices.map((c) => c.price)) : p.price;
    return (
      <div className={`card product ${soldOut ? 'out' : ''}`} onClick={() => openModal(p)} style={{ cursor: 'pointer' }}>
        {p.image ? (
          <img src={`/api/file?id=${p.image}`} alt={p.name} loading="lazy" style={{ width: '100%', height: 84, objectFit: 'cover', borderRadius: 10 }} />
        ) : (
          <div className="emoji">{p.emoji || '🍽️'}</div>
        )}
        <h3>{hotIds.has(p.id) && <span className="hot-tag">热销</span>}{p.name}</h3>
        <div className="spec">{merchantName(p.merchantId)}{p.flavors?.length ? ` · ${p.flavors.length} 种口味` : ''}</div>
        <div className="stock">{soldOut ? '已售罄' : `已售 ${sales[p.id] || 0} · 剩 ${p.stock}`}</div>
        <div className="bottom">
          <span className="price">¥{minPrice}<small> {hasOptions ? '起' : '/份'}</small></span>
          {hasOptions ? (
            <button className="btn small" disabled={closed || soldOut} onClick={(e) => { e.stopPropagation(); openModal(p); }}>选规格</button>
          ) : (
            <div className="stepper" onClick={(e) => e.stopPropagation()}>
              {qty > 0 && <button onClick={() => changeQty(p, '', '', -1)} disabled={closed}>−</button>}
              {qty > 0 && <span className="qty">{qty}</span>}
              <button className="plus" onClick={() => { changeQty(p, '', '', 1); showToast('已加入购物车'); }} disabled={closed || soldOut || qty >= p.stock}>+</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const flavorsShown = modal?.product.flavors?.filter((f) => !flavorQuery.trim() || f.toLowerCase().includes(flavorQuery.trim().toLowerCase())) ?? [];

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand">
          <img src="/icon-192.png" alt="校园美食站" className="logo-img" />
          <div>
            <h1>平邑一中 · 代购下单</h1>
            <p>选时段 → 选商家 / 分类 → 下单</p>
          </div>
        </div>
        <div className="top-links"><Link href="/orders">我的订单</Link></div>
      </div>

      {readyCount > 0 && (
        <Link href="/orders/" style={{ display: 'block' }}>
          <div className="notice" style={{ background: '#ecfdf5', borderColor: '#a7f3d0', color: '#065f46' }}>
            📢 你有 {readyCount} 个订单已可取货，点击查看取货信息 →
          </div>
        </Link>
      )}
      {settings && (
        <div className={`notice ${closed ? 'closed' : ''}`}>
          {closed ? '团长暂时关闭了下单，请稍后再来。' : settings.announcement || '随时可下单，选择取餐时间即可。'}
        </div>
      )}
      {settings?.announcementImage && (
        <img src={`/api/file?id=${settings.announcementImage}`} alt="公告图片" style={{ width: '100%', borderRadius: 12, marginBottom: 10, border: '1px solid var(--line)' }} />
      )}

      <div className="field" style={{ marginBottom: 8 }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜商品 / 口味 / 商家，如 奶茶、多肉葡萄" />
      </div>

      <div className="tabs" style={{ paddingBottom: 6 }}>
        {slotLabels.map((label) => (
          <button key={label} className={`tab ${slot === label ? 'active' : ''}`} onClick={() => setSlot(label)}>{label}</button>
        ))}
        {nextSlot && (
          <span className="meta-pill" style={{ alignSelf: 'center', whiteSpace: 'nowrap' }}>
            ⏳ {nextSlot.tomorrow ? '明天 ' : ''}{nextSlot.label} {nextSlot.time} · {Math.floor(nextSlot.diff / 60)}时{nextSlot.diff % 60}分
          </span>
        )}
      </div>

      <div className="tabs-admin" style={{ marginBottom: 10 }}>
        <button className={view === 'merchant' ? 'active' : ''} onClick={() => { setView('merchant'); setCategory('全部'); }}>按商家</button>
        <button className={view === 'category' ? 'active' : ''} onClick={() => { setView('category'); setMerchantId(''); }}>按分类</button>
      </div>

      {loading ? (
        <div className="grid">
          {[0, 1, 2, 3].map((i) => (
            <div className="card product skeleton" key={i}>
              <div className="sk sk-emoji" />
              <div className="sk sk-line" />
              <div className="sk sk-line short" />
            </div>
          ))}
        </div>
      ) : view === 'merchant' && !merchantId ? (
        <>
          {myProducts.length > 0 && (
            <>
              <div className="muted" style={{ marginBottom: 6 }}>我的常买</div>
              <div className="tabs" style={{ paddingBottom: 8 }}>
                {myProducts.map(({ it, product }) => (
                  <button key={`${it.productId}|${it.option}|${it.flavor}`} className="tab" onClick={() => openModal(product, it.option, it.flavor)}>
                    {product.emoji || '🍽️'} {product.name}{it.option ? `·${it.option}` : ''}
                  </button>
                ))}
              </div>
            </>
          )}
          {hot.length > 0 && !search && (
            <>
              <div className="muted" style={{ marginBottom: 6 }}>热销推荐</div>
              <div className="tabs" style={{ paddingBottom: 8 }}>
                {hot.map(({ product, qty }) => (
                  <button key={product.id} className="tab" onClick={() => openModal(product)}>🔥 {product.name} · 已售{qty}</button>
                ))}
              </div>
            </>
          )}
          <div className="grid">
            {merchantsShown.map((m) => {
              const items = searched.filter((p) => p.merchantId === m.id);
              const minPrice = Math.min(...items.map((p) => (p.options?.length ? Math.min(...p.options[0].choices.map((c) => c.price)) : p.price)));
              return (
                <button key={m.id} className="card product" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => { setMerchantId(m.id); setCategory('全部'); }}>
                  <div className="emoji">{m.emoji || '🏪'}</div>
                  <h3>{m.name}</h3>
                  <div className="spec">{m.desc || `${items.length} 个商品`}</div>
                  <div className="stock">{items.length} 个商品 · ¥{minPrice} 起</div>
                </button>
              );
            })}
            {merchantsShown.length === 0 && <div className="empty">没有找到相关商家或商品</div>}
          </div>
        </>
      ) : (
        <>
          {view === 'merchant' && merchantId && (
            <div className="card" style={{ marginBottom: 10 }}>
              <button className="btn small ghost" onClick={() => { setMerchantId(''); setCategory('全部'); }}>← 返回商家列表</button>
              <div style={{ marginTop: 8 }}>
                <b>{merchants.find((m) => m.id === merchantId)?.emoji} {merchantName(merchantId)}</b>
                <div className="muted">{merchants.find((m) => m.id === merchantId)?.desc}</div>
              </div>
            </div>
          )}
          {categories.length > 1 && (
            <div className="tabs" style={{ paddingTop: 0 }}>
              {categories.map((c) => (
                <button key={c} className={`tab ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>{c === '全部' ? c : `${catEmoji(c)} ${c}`}</button>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
            <select value={sort} onChange={(e) => setSort(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '6px 8px', fontSize: 12 }}>
              <option value="default">默认排序</option>
              <option value="sales">按销量</option>
              <option value="price">按价格从低到高</option>
            </select>
            <label className="check"><input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />只看有货</label>
          </div>
          {listProducts.length === 0 ? (
            <div className="empty">该分类下暂时没有商品</div>
          ) : (
            <div className="grid">
              {listProducts.map((p) => <ProductCard key={p.id} p={p} />)}
            </div>
          )}
        </>
      )}

      {count > 0 && (
        <div className="cartbar">
          <div className="cartbar-inner">
            <div className="info">已选 {count} 件<b>¥{total}</b></div>
            <Link className="btn" href="/checkout/">去结算</Link>
          </div>
        </div>
      )}

      {toastMsg && <div className="toast">{toastMsg}</div>}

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
                <small>¥{modalPrice} {modal.product.flavors?.length ? `· ${modal.product.flavors.length} 种口味` : ''}</small>
              </div>
            </div>
            {modal.product.options?.[0] && (
              <>
                <div className="muted" style={{ margin: '10px 0 6px' }}>{modal.product.options[0].name}</div>
                <div className="chips">
                  {modal.product.options[0].choices.map((c) => (
                    <button key={c.label} className={`chip ${modal.option === c.label ? 'active' : ''}`} onClick={() => setModal({ ...modal, option: c.label })}>
                      {c.label} ¥{c.price}
                    </button>
                  ))}
                </div>
              </>
            )}
            {modal.product.flavors?.length ? (
              <>
                <div className="muted" style={{ margin: '10px 0 6px' }}>口味</div>
                {modal.product.flavors.length > 8 && (
                  <input value={flavorQuery} onChange={(e) => setFlavorQuery(e.target.value)} placeholder="搜索口味" style={{ width: '100%', border: '1px solid var(--line)', borderRadius: 8, padding: '6px 8px', fontSize: 12, marginBottom: 6 }} />
                )}
                <div className="chips grid2">
                  {flavorsShown.map((f) => (
                    <button key={f} className={`chip ${modal.flavor === f ? 'active' : ''}`} onClick={() => setModal({ ...modal, flavor: f })}>{f}</button>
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
              <button className="btn" onClick={confirmModal}>加入购物车 ¥{Math.round(modalPrice * modal.qty * 100) / 100}</button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
