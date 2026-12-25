'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import type { Merchant, Product, ServiceModule, Settings } from '@/lib/types';
import { cartCount, entryKey, entryPrice, loadCart, saveCart, type Cart, type CartEntry } from '@/lib/cart';
const BottomNav = dynamic(() => import('@/components/BottomNav'), { ssr: false });

interface ModalState { product: Product; option: string; flavor: string; qty: number; }
interface MyItem { productId: string; option: string; flavor: string; }
export interface Snapshot {
  products: Product[];
  settings: Settings | null;
  merchants: Merchant[];
  services: ServiceModule[];
  sales: Record<string, number>;
}

const CAT_EMOJI: Record<string, string> = { 炒酸奶: '🍧', 酸奶罐罐: '🥛', 馄饨: '🥟', 麻辣烫: '🍜', 三明治: '🥪', 麻糍: '🍡', 焗饭系列: '🍚', 披萨系列: '🍕', 拌饭系列: '🍚', 塞牙缝系列: '🍟', 另外加料: '➕', 招牌简餐: '🍱', 进店必点: '🔥', 招牌推荐: '⭐', 轻乳鲜茶: '🍵', 水果鲜茶: '🍋', 风味果奶: '🥛', 噗呲气泡: '🫧' };
const catEmoji = (c: string) => CAT_EMOJI[c] || '🍴';

export default function HomeClient({ initial }: { initial: Snapshot | null }) {
  const [products, setProducts] = useState<Product[]>(initial?.products ?? []);
  const [settings, setSettings] = useState<Settings | null>(initial?.settings ?? null);
  const [merchants, setMerchants] = useState<Merchant[]>(initial?.merchants ?? []);
  const [services, setServices] = useState<ServiceModule[]>(initial?.services ?? []);
  const [sales, setSales] = useState<Record<string, number>>(initial?.sales ?? {});
  const [cart, setCart] = useState<Cart>({});
  const [slot, setSlot] = useState(initial?.settings?.pickupTimes?.[0]?.label ?? '');
  const [mode, setMode] = useState<'home' | 'merchant' | 'category'>('home');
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
  const [cartOpen, setCartOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<{ key: string; product: Product; option: string; flavor: string; qty: number } | null>(null);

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
          setServices(d.services ?? []);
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

  const categoriesAll = useMemo(() => {
    const count = new Map<string, number>();
    for (const p of slotProducts) count.set(p.category, (count.get(p.category) || 0) + 1);
    return Array.from(count.entries()).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [slotProducts]);
  const gridCategories = categoriesAll.slice(0, 8);

  const merchantsShown = useMemo(
    () => merchants.filter((m) => searched.some((p) => p.merchantId === m.id)),
    [merchants, searched],
  );
  const categories = useMemo(() => ['全部', ...Array.from(new Set(searched.map((p) => p.category)))], [searched]);
  const listProducts = useMemo(() => {
    let list = searched;
    if (mode === 'merchant' && merchantId) list = list.filter((p) => p.merchantId === merchantId);
    if (mode === 'category' && category !== '全部') list = list.filter((p) => p.category === category);
    if (inStock) list = list.filter((p) => p.stock > 0);
    if (sort === 'sales') list = [...list].sort((a, b) => (sales[b.id] || 0) - (sales[a.id] || 0));
    if (sort === 'price') list = [...list].sort((a, b) => (a.options?.length ? Math.min(...a.options[0].choices.map((c) => c.price)) : a.price) - (b.options?.length ? Math.min(...b.options[0].choices.map((c) => c.price)) : b.price));
    return list;
  }, [searched, mode, merchantId, category, inStock, sort, sales]);

  const hot = useMemo(
    () =>
      Object.entries(sales)
        .map(([id, qty]) => ({ product: slotProducts.find((p) => p.id === id), qty }))
        .filter((x): x is { product: Product; qty: number } => !!x.product)
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 6),
    [sales, slotProducts],
  );
  const hotIds = useMemo(() => new Set(hot.map((h) => h.product.id)), [hot]);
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
  function updateCart(next: Cart) { setCart(next); saveCart(next); }
  function removeEntry(key: string) { const next = { ...cart }; delete next[key]; updateCart(next); }
  function clearCart() { if (window.confirm('确定清空购物车吗？')) updateCart({}); }
  function confirmEdit() {
    if (!editEntry) return;
    const { key, product, option, flavor, qty } = editEntry;
    const newKey = entryKey(product.id, option, flavor);
    const next = { ...cart };
    delete next[key];
    next[newKey] = { productId: product.id, option, flavor, qty: (next[newKey]?.qty ?? 0) + qty };
    updateCart(next);
    setEditEntry(null);
  }
  const cartGroups = useMemo(() => {
    const map = new Map<string, { mid: string; name: string; emoji: string; items: { key: string; e: CartEntry; product: Product; price: number }[] }>();
    for (const [key, e] of Object.entries(cart)) {
      const product = products.find((p) => p.id === e.productId);
      if (!product) continue;
      const mid = product.merchantId || '';
      const m = merchants.find((x) => x.id === mid);
      if (!map.has(mid)) map.set(mid, { mid, name: m?.name || '未归属商家', emoji: m?.emoji || '🏪', items: [] });
      map.get(mid)!.items.push({ key, e, product, price: entryPrice(product, e.option) });
    }
    return Array.from(map.values());
  }, [cart, products, merchants]);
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
      <div className="home-hero">
        <div className="hero-top">
          <div className="hero-brand">校园美食站</div>
          <div className="hero-right"><Link href="/orders/">我的订单</Link></div>
        </div>
        <div className="hero-search">
          <span style={{ marginRight: 6 }}>🔍</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜索商家、商品、口味" />
        </div>
        <div className="hero-slots">
          {slotLabels.map((label) => (
            <button key={label} className={slot === label ? 'active' : ''} onClick={() => setSlot(label)}>{label}</button>
          ))}
          {nextSlot && <span className="hero-tip">⏳ {nextSlot.tomorrow ? '明天 ' : ''}{nextSlot.label} {nextSlot.time}</span>}
        </div>
      </div>

      {readyCount > 0 && (
        <Link href="/orders/" style={{ display: 'block' }}>
          <div className="notice" style={{ background: '#ecfdf5', borderColor: '#a7f3d0', color: '#065f46' }}>
            📢 你有 {readyCount} 个订单已可取货，点击查看取货信息 →
          </div>
        </Link>
      )}

      {settings && (
        <div className={`notice ${closed ? 'closed' : ''}`} style={{ marginTop: 10 }}>
          {closed ? '团长暂时关闭了下单，请稍后再来。' : settings.announcement || '随时可下单，选择取餐时间即可。'}
        </div>
      )}
      {settings?.announcementImage && (
        <img src={`/api/file?id=${settings.announcementImage}`} alt="公告图片" style={{ width: '100%', borderRadius: 12, marginBottom: 10, border: '1px solid var(--line)' }} />
      )}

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
      ) : mode === 'home' ? (
        <>
          <div className="icon-grid">
            <button className="icon-item" onClick={() => { setMode('category'); setCategory('全部'); }}>
              <span className="icon-circle">🍽️</span><span>全部</span>
            </button>
            {gridCategories.map((c) => (
              <button key={c} className="icon-item" onClick={() => { setMode('category'); setCategory(c); }}>
                <span className="icon-circle">{catEmoji(c)}</span><span>{c}</span>
              </button>
            ))}
          </div>

          {services.length > 0 && !search && (
            <>
              <div className="section-title">🧩 校园服务</div>
              <div className="icon-grid">
                {services.map((sv) => (
                  <Link key={sv.id} href={`/service/?id=${encodeURIComponent(sv.id)}`} className="icon-item" style={{ textDecoration: 'none' }}>
                    <span className="icon-circle">{sv.emoji || '✨'}</span><span>{sv.name}</span>
                  </Link>
                ))}
              </div>
            </>
          )}

          {hot.length > 0 && !search && (
            <>
              <div className="section-title">🔥 热销推荐</div>
              <div className="hot-scroll">
                {hot.map(({ product, qty }) => (
                  <button key={product.id} className="hot-card" onClick={() => openModal(product)}>
                    {product.image ? <img src={`/api/file?id=${product.image}`} alt="" style={{ width: '100%', height: 56, objectFit: 'cover', borderRadius: 8 }} /> : <div className="emoji">{product.emoji || '🍽️'}</div>}
                    <h4>{product.name}</h4>
                    <div className="muted">已售 {qty}</div>
                    <div className="price">¥{product.options?.length ? Math.min(...product.options[0].choices.map((c) => c.price)) : product.price}{product.options?.length ? ' 起' : ''}</div>
                  </button>
                ))}
              </div>
            </>
          )}

          {myProducts.length > 0 && !search && (
            <>
              <div className="section-title">我的常买</div>
              <div className="tabs" style={{ paddingBottom: 8 }}>
                {myProducts.map(({ it, product }) => (
                  <button key={`${it.productId}|${it.option}|${it.flavor}`} className="tab" onClick={() => openModal(product, it.option, it.flavor)}>
                    {product.emoji || '🍽️'} {product.name}{it.option ? `·${it.option}` : ''}
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="section-title">🏪 附近商家 <span className="muted">{merchantsShown.length} 家</span></div>
          {merchantsShown.length === 0 && <div className="empty">没有找到相关商家或商品</div>}
          {merchantsShown.map((m) => {
            const items = searched.filter((p) => p.merchantId === m.id);
            const minPrice = Math.min(...items.map((p) => (p.options?.length ? Math.min(...p.options[0].choices.map((c) => c.price)) : p.price)));
            return (
              <button key={m.id} className="merchant-card" onClick={() => { setMode('merchant'); setMerchantId(m.id); setCategory('全部'); }}>
                <span className="merchant-logo">{m.emoji || '🏪'}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <h3>{m.name}</h3>
                  <div className="desc">{m.desc || '校园美食'}</div>
                  <div className="meta">{items.length} 个商品 · ¥{minPrice} 起</div>
                </span>
                <span className="btn small">去点单</span>
              </button>
            );
          })}
        </>
      ) : (
        <>
          <button className="home-back" onClick={() => { setMode('home'); setMerchantId(''); setCategory('全部'); }}>← 返回首页</button>
          {mode === 'merchant' && merchantId && (
            <div className="card" style={{ marginBottom: 10 }}>
              <b>{merchants.find((m) => m.id === merchantId)?.emoji} {merchantName(merchantId)}</b>
              <div className="muted">{merchants.find((m) => m.id === merchantId)?.desc}</div>
            </div>
          )}
          <div className="tabs" style={{ paddingTop: 0 }}>
            {categories.map((c) => (
              <button key={c} className={`tab ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>{c === '全部' ? c : `${catEmoji(c)} ${c}`}</button>
            ))}
          </div>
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
            <button type="button" className="cart-open" onClick={() => setCartOpen(true)}>
              🛒 已选 {count} 件 <b>¥{total}</b>
            </button>
            <Link className="btn" href="/checkout/">去结算</Link>
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="modal-mask" onClick={() => setCartOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <b>购物车（{count} 件）</b>
              <button className="btn small gray" onClick={() => setCartOpen(false)}>关闭</button>
            </div>
            {cartGroups.map((g) => (
              <div key={g.mid} style={{ marginBottom: 8 }}>
                <div className="muted" style={{ marginBottom: 4 }}>{g.emoji} {g.name}</div>
                {g.items.map(({ key, e, product, price }) => (
                  <div className="line-item" key={key}>
                    <div className="emoji">{product.emoji || '🍽️'}</div>
                    <div className="name">
                      {product.name}
                      {(e.option || e.flavor) && <span className="muted">（{e.option}{e.option && e.flavor ? '/' : ''}{e.flavor}）</span>}
                      <small>¥{price} × {e.qty}</small>
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        <button className="btn small gray" onClick={() => setEditEntry({ key, product, option: e.option, flavor: e.flavor, qty: e.qty })}>改规格</button>
                        <button className="btn small danger" onClick={() => removeEntry(key)}>删除</button>
                      </div>
                    </div>
                    <div className="stepper">
                      <button onClick={() => changeQty(product, e.option, e.flavor, -1)}>−</button>
                      <span className="qty">{e.qty}</span>
                      <button className="plus" onClick={() => changeQty(product, e.option, e.flavor, 1)} disabled={e.qty >= product.stock}>+</button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn gray" onClick={clearCart}>清空</button>
              <Link className="btn" style={{ flex: 1 }} href="/checkout/" onClick={() => setCartOpen(false)}>去结算 ¥{total}</Link>
            </div>
          </div>
        </div>
      )}

      {editEntry && (
        <div className="modal-mask" onClick={() => setEditEntry(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <b>修改规格</b>
              <button className="btn small gray" onClick={() => setEditEntry(null)}>×</button>
            </div>
            <div className="line-item" style={{ borderBottom: 'none' }}>
              <div className="emoji">{editEntry.product.emoji || '🍽️'}</div>
              <div className="name">{editEntry.product.name}</div>
            </div>
            {editEntry.product.options?.[0] && (
              <>
                <div className="muted" style={{ margin: '10px 0 6px' }}>{editEntry.product.options[0].name}</div>
                <div className="chips">
                  {editEntry.product.options[0].choices.map((c) => (
                    <button key={c.label} className={`chip ${editEntry.option === c.label ? 'active' : ''}`} onClick={() => setEditEntry({ ...editEntry, option: c.label })}>{c.label} ¥{c.price}</button>
                  ))}
                </div>
              </>
            )}
            {editEntry.product.flavors?.length ? (
              <>
                <div className="muted" style={{ margin: '10px 0 6px' }}>口味</div>
                <div className="chips grid2">
                  {editEntry.product.flavors.map((f) => (
                    <button key={f} className={`chip ${editEntry.flavor === f ? 'active' : ''}`} onClick={() => setEditEntry({ ...editEntry, flavor: f })}>{f}</button>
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
