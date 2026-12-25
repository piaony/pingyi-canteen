'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Order, Product, Settings } from '@/lib/types';
import { entryPrice, loadCart, saveCart, type Cart } from '@/lib/cart';
import { uploadImage } from '@/lib/upload';

function todayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());
}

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
  const [paymentMethod, setPaymentMethod] = useState<'scan' | 'cash'>('scan');
  const [cashGiven, setCashGiven] = useState('');
  const [cashChange, setCashChange] = useState('');
  const [proofId, setProofId] = useState('');
  const [proofPreview, setProofPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [preorder, setPreorder] = useState(false);
  const [pickupDate, setPickupDate] = useState(todayStr());
  const [pickupTime, setPickupTime] = useState('');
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
        const firstPoint = s.settings?.pickupPoints?.[0] ?? '';
        setPickupPoint(firstPoint);
        setPickupTime(s.settings?.pickupTimes?.[0]?.time ?? s.settings?.pickup ?? '');
        try {
          const info = JSON.parse(window.localStorage.getItem('py_last_info') || '{}');
          if (info.name) setName(info.name);
          if (info.className) setClassName(info.className);
          if (info.phone) setPhone(info.phone);
          if (info.pickupPoint && (s.settings?.pickupPoints ?? []).includes(info.pickupPoint)) setPickupPoint(info.pickupPoint);
          if (info.deliveryAddress) setDeliveryAddress(info.deliveryAddress);
        } catch {}
      })
      .finally(() => setLoaded(true));
  }, []);

  const lines = useMemo(
    () =>
      Object.entries(cart)
        .map(([key, e]) => {
          const product = products.find((p) => p.id === e.productId);
          if (!product) return null;
          return { key, product, option: e.option, flavor: e.flavor, qty: e.qty, price: entryPrice(product, e.option) };
        })
        .filter((x): x is { key: string; product: Product; option: string; flavor: string; qty: number; price: number } => !!x),
    [cart, products],
  );
  const goodsTotal = Math.round(lines.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100;
  const units = useMemo(
    () => lines.reduce((s, l) => s + Math.ceil(l.qty / Math.max(1, Math.floor(l.product.perUnit || 1))), 0),
    [lines],
  );
  const deliveryFee = useMemo(() => {
    if (deliveryMethod !== 'delivery') return 0;
    const label = (settings?.pickupTimes ?? []).find((t) => t.time === pickupTime)?.label || '';
    const mf = settings?.morningFee ?? { base: 1, included: 3, extra: 0.25 };
    let fee = 0;
    if (label === '早上') fee = units <= mf.included ? mf.base : mf.base + (units - mf.included) * mf.extra;
    else fee = units * Number(settings?.otherFeePerUnit ?? 0.8);
    return Math.round(fee * 100) / 100;
  }, [deliveryMethod, pickupTime, units, settings]);
  const total = Math.round((goodsTotal + deliveryFee) * 100) / 100;

  function setQty(key: string, qty: number) {
    const next = { ...cart };
    if (qty <= 0) delete next[key];
    else if (next[key]) next[key] = { ...next[key], qty };
    setCart(next);
    saveCart(next);
  }

  function onGiven(v: string) {
    setCashGiven(v);
    const g = Number(v);
    if (Number.isFinite(g) && g >= total) setCashChange(String(Math.round((g - total) * 100) / 100));
  }

  async function onPickProof(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const id = await uploadImage(file);
      setProofId(id);
      setProofPreview(URL.createObjectURL(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败');
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    setError('');
    if (lines.length === 0) return setError('购物车是空的');
    if (!name.trim()) return setError('请填写姓名');
    if (!className.trim()) return setError('请填写班级');
    if (!pickupPoint) return setError('请选择取货点');
    if (phone && !/^1\d{10}$/.test(phone)) return setError('手机号格式不正确（11 位）');
    if (!proofId) return setError('必须上传付款凭证（带时间的截图），否则视为未付款');
    if (paymentMethod === 'cash') {
      const g = Number(cashGiven), c = Number(cashChange);
      if (!cashGiven || !cashChange || !Number.isFinite(g) || !Number.isFinite(c)) return setError('请填写给多少钱和应找多少钱');
      if (Math.round((g - c) * 100) / 100 !== total) return setError(`给的钱和找零对不上，订单合计 ¥${total}`);
    }
    if (deliveryMethod === 'delivery' && !deliveryAddress.trim()) return setError('请填写送货地址（班级/座位/楼栋）');
    if (!pickupTime) return setError('请选择取餐时间');
    if (preorder && !pickupDate) return setError('请选择预订日期');
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, className, pickupPoint, phone, note,
          paymentMethod, cashGiven: paymentMethod === 'cash' ? Number(cashGiven) : undefined,
          cashChange: paymentMethod === 'cash' ? Number(cashChange) : undefined,
          proofId, deliveryMethod, deliveryAddress,
          preorder, pickupDate: preorder ? pickupDate : '', pickupTime,
          items: lines.map((l) => ({ productId: l.product.id, qty: l.qty, note: notes[l.key] || '', option: l.option, flavor: l.flavor })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '下单失败');
      setDone(data.order as Order);
      window.localStorage.setItem('py_last_code', data.order.code);
      try {
        window.localStorage.setItem('py_last_info', JSON.stringify({ name, className, phone, pickupPoint, deliveryAddress }));
        const codes: string[] = JSON.parse(window.localStorage.getItem('py_my_codes') || '[]');
        if (!codes.includes(data.order.code)) window.localStorage.setItem('py_my_codes', JSON.stringify([...codes, data.order.code].slice(-20)));
      } catch {}
      try {
        const prev = JSON.parse(window.localStorage.getItem('py_my_items') || '[]');
        const mine = lines.map((l) => ({ productId: l.product.id, option: l.option, flavor: l.flavor }));
        const merged = [...mine, ...prev.filter((p: { productId: string; option: string; flavor: string }) => !mine.some((m) => m.productId === p.productId && m.option === p.option && m.flavor === p.flavor))].slice(0, 10);
        window.localStorage.setItem('py_my_items', JSON.stringify(merged));
      } catch {}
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
      `取货方式：${done.deliveryMethod === 'delivery' ? `送货上门 ${done.deliveryAddress}` : `自取 ${done.pickupPoint}`}`,
      `付款方式：${done.paymentMethod === 'cash' ? `现金 给¥${done.cashGiven} 找¥${done.cashChange}` : '扫码'}`,
      `取餐时间：${done.preorder ? `${done.pickupDate} ` : ''}${done.pickupLabel || ''} ${done.pickupTime}`,
      ...done.items.map((it) => `${it.name} × ${it.qty}${it.note ? `（${it.note}）` : ''}`),
      `合计：¥${done.total}`,
    ].join('\n');
    navigator.clipboard?.writeText(text).then(
      () => alert('订单信息已复制，可以发给团长'),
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
              <p>请保存订单号并上传/保留付款凭证</p>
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
            {done.deliveryMethod === 'delivery' ? `送货上门：${done.deliveryAddress}（小费 ¥${done.deliveryFee}）` : `取货点：${done.pickupPoint}`}
            <br />
            {done.paymentMethod === 'cash' ? `现金：给 ¥${done.cashGiven}，应找 ¥${done.cashChange}` : '扫码支付'}
            {` · ${done.preorder ? `预订 ${done.pickupDate} ` : ''}${done.pickupLabel || ''} ${done.pickupTime}`}
          </div>
          <div className="notice" style={{ marginTop: 14, textAlign: 'left' }}>
            付款凭证已上传。团长确认收款后会更新订单状态，取货/送货时请出示订单号。
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn ghost" style={{ flex: 1 }} onClick={copyInfo}>复制订单信息</button>
            <Link className="btn" style={{ flex: 1 }} href="/orders">查看订单</Link>
          </div>
        </div>
        <div className="footer-links"><Link href="/">返回菜单</Link></div>
      </div>
    );
  }

  if (!loaded) return <div className="wrap"><div className="empty">加载中…</div></div>;

  if (lines.length === 0) {
    return (
      <div className="wrap">
        <div className="page-title">结算</div>
        <div className="empty">购物车是空的<div style={{ marginTop: 14 }}><Link className="btn" href="/">去选商品</Link></div></div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <div className="page-title">确认订单</div>
      <p className="page-sub">随时可下单，选择取餐时间即可</p>

      <div className="card" style={{ marginBottom: 12 }}>
        {lines.map(({ key, product, option, flavor, qty, price }) => (
          <div className="line-item" key={key}>
            <div className="emoji">{product.emoji || '🍽️'}</div>
            <div className="name">
              {product.name}
              {(option || flavor) && <span className="muted">（{option}{option && flavor ? '/' : ''}{flavor}）</span>}
              <small>¥{price} × {qty}</small>
              <input className="note-input" placeholder="备注：少辣 / 去冰 / 加珍珠…" value={notes[key] || ''} onChange={(e) => setNotes({ ...notes, [key]: e.target.value })} />
            </div>
            <div className="stepper">
              <button onClick={() => setQty(key, qty - 1)}>−</button>
              <span className="qty">{qty}</span>
              <button className="plus" onClick={() => setQty(key, qty + 1)} disabled={qty >= product.stock}>+</button>
            </div>
          </div>
        ))}
        <div className="total-row"><span>商品合计</span><b>¥{goodsTotal}</b></div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="field">
          <label>付款方式 *</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={`btn small ${paymentMethod === 'scan' ? '' : 'gray'}`} style={{ flex: 1 }} onClick={() => setPaymentMethod('scan')}>扫码支付</button>
            <button type="button" className={`btn small ${paymentMethod === 'cash' ? '' : 'gray'}`} style={{ flex: 1 }} onClick={() => setPaymentMethod('cash')}>现金支付</button>
          </div>
        </div>
        {paymentMethod === 'scan' && (
          <div style={{ marginBottom: 12 }}>
            <div className="muted" style={{ marginBottom: 6 }}>扫描团长收款码付款</div>
            {settings?.qrFileId ? (
              <img className="qr" src={`/api/file?id=${settings.qrFileId}`} alt="收款码" />
            ) : settings?.qrUrl ? (
              <img className="qr" src={settings.qrUrl} alt="收款码" />
            ) : (
              <div className="notice">团长暂未上传收款码，请联系团长付款。</div>
            )}
          </div>
        )}
        {paymentMethod === 'cash' && (
          <div className="row2">
            <div className="field">
              <label>给多少钱 *</label>
              <input inputMode="decimal" value={cashGiven} onChange={(e) => onGiven(e.target.value)} placeholder={`例如 ${total}`} />
            </div>
            <div className="field">
              <label>应找多少钱 *</label>
              <input inputMode="decimal" value={cashChange} onChange={(e) => setCashChange(e.target.value)} placeholder="自动计算" />
            </div>
          </div>
        )}
        <div className="field">
          <label>付款凭证 *（必须带时间）</label>
          <input type="file" accept="image/*" onChange={onPickProof} />
          {uploading && <div className="muted">上传中…</div>}
          {proofPreview && <img src={proofPreview} alt="凭证预览" style={{ width: 90, borderRadius: 8, marginTop: 8 }} />}
          <div className="muted" style={{ marginTop: 6 }}>
            请上传带时间的付款截图（微信/支付宝详情页时间），没有凭证视为未付款。
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="field">
          <label>取货方式 *</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={`btn small ${deliveryMethod === 'pickup' ? '' : 'gray'}`} style={{ flex: 1 }} onClick={() => setDeliveryMethod('pickup')}>到点自取</button>
            <button type="button" className={`btn small ${deliveryMethod === 'delivery' ? '' : 'gray'}`} style={{ flex: 1 }} onClick={() => setDeliveryMethod('delivery')}>
              送货上门（计件）
            </button>
          </div>
        </div>
        {deliveryMethod === 'pickup' ? (
          <div className="field">
            <label>取货点 *</label>
            <select value={pickupPoint} onChange={(e) => setPickupPoint(e.target.value)}>
              {(settings?.pickupPoints ?? []).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        ) : (
          <div className="field">
            <label>送货地址 *（班级 / 座位 / 楼栋）</label>
            <input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="如 高二3班 第4排" maxLength={60} />
          </div>
        )}
        <div className="field">
          <label>取餐时间 *（必选）</label>
          <div className="chips">
            {(settings?.pickupTimes ?? []).map((t) => (
              <button
                type="button"
                key={t.label + t.time}
                className={`chip ${pickupTime === t.time ? 'active' : ''}`}
                onClick={() => setPickupTime(t.time)}
              >
                {t.label} {t.time}
              </button>
            ))}
          </div>
        </div>
        <label className="check" style={{ marginBottom: 8 }}>
          <input type="checkbox" checked={preorder} onChange={(e) => setPreorder(e.target.checked)} />
          预订（选择未来日期取货，时间用上面的取餐时段）
        </label>
        {preorder && (
          <div className="field">
            <label>预订日期 *</label>
            <input type="date" value={pickupDate} min={todayStr()} onChange={(e) => setPickupDate(e.target.value)} />
          </div>
        )}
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
          <label>手机号（选填，用于查订单）</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="11 位手机号" inputMode="numeric" maxLength={11} />
        </div>
        <div className="field">
          <label>订单备注（选填）</label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="如：放学后取、帮我留一份…" maxLength={100} />
        </div>
        <div className="total-row" style={{ margin: '6px 0' }}>
          <span className="muted">商品合计</span><span>¥{goodsTotal}</span>
        </div>
        <div className="total-row" style={{ margin: '6px 0' }}>
          <span className="muted">配送费</span><span>¥{deliveryFee}</span>
        </div>
        <div className="total-row">
          <span>合计</span><b>¥{total}</b>
        </div>
        <details className="card" style={{ marginBottom: 10, padding: 10 }}>
          <summary style={{ fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>下单须知</summary>
          <div className="muted" style={{ marginTop: 8, lineHeight: 1.8 }}>
            1. 现金和扫码都必须上传带时间的付款凭证，否则视为未付款。<br />
            2. 现金支付请填写给多少钱、应找多少钱，团长收款后也会上传凭证。<br />
            3. 配送费仅对送到教室收取：早上 3 件内 {settings?.morningFee?.base ?? 1} 元，超出每件 +{settings?.morningFee?.extra ?? 0.25} 元；中午/晚上每件 {settings?.otherFeePerUnit ?? 0.8} 元；自取免费。<br />
            4. 预订请选择未来日期和取餐时段；取货时出示订单号。<br />
            5. 待付款订单可自行取消，取货后请点「确认已取货」。
          </div>
        </details>
        {settings?.contact && (
          <div className="muted" style={{ marginBottom: 10 }}>
            联系团长：<a href={settings.contact.startsWith('tel:') ? settings.contact : /^1\d{10}$/.test(settings.contact) ? `tel:${settings.contact}` : undefined}>{settings.contact}</a>
          </div>
        )}
        {error && <div className="error">{error}</div>}
        <button className="btn block" onClick={submit} disabled={submitting || uploading}>
          {submitting ? '提交中…' : `提交订单 · ¥${total}`}
        </button>
      </div>

      <div className="footer-links"><Link href="/">返回菜单</Link></div>
    </div>
  );
}
