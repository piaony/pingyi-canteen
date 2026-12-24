'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Order, Settings } from '@/lib/types';

interface Me { id: string; role: string; username: string; name: string; earnings?: number; }

export default function RiderPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [className, setClassName] = useState('');
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [pending, setPending] = useState<Order[]>([]);
  const [mine, setMine] = useState<Order[]>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function loadRider() {
    const res = await fetch('/api/rider/data', { cache: 'no-store' });
    if (res.status === 401) { setMe(null); return; }
    const d = await res.json();
    if (!res.ok) { setError(d.error || '加载失败'); return; }
    setMe(d.user); setPending(d.pending ?? []); setMine(d.mine ?? []);
  }

  useEffect(() => {
    fetch('/api/auth/me').then((r) => r.json()).then((d) => {
      if (d.user?.role === 'rider') return loadRider();
    }).finally(() => setLoaded(true));
    fetch('/api/settings').then((r) => r.json()).then((d) => {
      setQuestions(d.settings?.riderQuestions ?? []);
    }).catch(() => {});
  }, []);

  async function login() {
    setError(''); setMsg('');
    const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d.error || '登录失败');
    if (d.user?.role !== 'rider') { await fetch('/api/auth/logout', { method: 'POST' }); return setError('该账号不是送货员账号'); }
    setPassword(''); await loadRider();
  }

  async function register() {
    setError(''); setMsg('');
    const res = await fetch('/api/auth/register-rider', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, name, phone, className, answers }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d.error || '注册失败');
    setMsg('注册成功，等待团长/董事审核通过后即可登录');
    setMode('login');
  }

  async function complete(orderId: string) {
    const res = await fetch('/api/rider/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId, action: 'complete' }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d.error || '操作失败');
    await loadRider();
  }
  async function accept(orderId: string) {
    const res = await fetch('/api/rider/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId, action: 'accept' }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d.error || '接单失败');
    await loadRider();
  }

  if (!loaded) return <div className="wrap"><div className="empty">加载中…</div></div>;

  if (me) {
    return (
      <div className="wrap">
        <div className="topbar">
          <div className="brand"><div className="logo">🛵</div><div><h1>送货员</h1><p>{me.name || me.username} · 酬劳 ¥{me.earnings ?? 0}</p></div></div>
          <div className="top-links"><Link href="/">菜单</Link><button onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); setMe(null); }}>退出</button></div>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="page-title">待接单</div>
        {pending.length === 0 && <div className="empty">暂无待配送订单</div>}
        {pending.map((o) => (
          <div className="admin-order" key={o.id}>
            <div className="order-head"><span className="code">{o.code} · {o.name}（{o.className}）</span><span className={`badge ${o.status}`}>{o.status === 'paid' ? '已付款' : '可取货'}</span></div>
            <div className="order-meta">地址：{o.deliveryAddress}<br />电话：{o.phone || '未填'}{o.preorder ? ` · 预订 ${o.pickupDate} ${o.pickupTime}` : ''}</div>
            <div className="order-items">{o.items.map((it, i) => <div key={i}><span>{it.name} × {it.qty}</span><span>¥{it.price * it.qty}</span></div>)}</div>
            <div className="total-row" style={{ margin: '8px 0 0' }}><span className="muted">合计</span><b>¥{o.total}</b></div>
            <div className="admin-actions"><button className="btn small" onClick={() => accept(o.id)}>接单（得 ¥{o.deliveryFee || 0}）</button></div>
          </div>
        ))}
        <div className="page-title" style={{ marginTop: 18 }}>我的配送</div>
        {mine.length === 0 && <div className="empty">还没有接单</div>}
        {mine.map((o) => (
          <div className="admin-order" key={o.id}>
            <div className="order-head"><span className="code">{o.code} · {o.name}（{o.className}）</span><span className={`badge ${o.status === 'completed' ? 'completed' : 'paid'}`}>{o.status === 'completed' ? '已送达' : '配送中'}</span></div>
            <div className="order-meta">地址：{o.deliveryAddress}<br />电话：{o.phone || '未填'}{o.preorder ? ` · 预订 ${o.pickupDate} ${o.pickupTime}` : ''}</div>
            <div className="order-items">{o.items.map((it, i) => <div key={i}><span>{it.name} × {it.qty}</span><span>¥{it.price * it.qty}</span></div>)}</div>
            <div className="total-row" style={{ margin: '8px 0 0' }}><span className="muted">合计</span><b>¥{o.total}</b></div>
            {o.status !== 'completed' && (
              <div className="admin-actions"><button className="btn small" onClick={() => complete(o.id)}>我已送达（得 ¥{o.deliveryFee || 0}）</button></div>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand"><div className="logo">🛵</div><div><h1>送货员</h1><p>注册 / 登录</p></div></div>
        <div className="top-links"><Link href="/">返回菜单</Link></div>
      </div>
      <div className="tabs-admin" style={{ marginBottom: 12 }}>
        <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>登录</button>
        <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>注册</button>
      </div>
      {msg && <div className="notice">{msg}</div>}
      {error && <div className="error">{error}</div>}
      <div className="card">
        {mode === 'register' && (
          <>
            <div className="row2">
              <div className="field"><label>姓名 *</label><input value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div className="field"><label>班级</label><input value={className} onChange={(e) => setClassName(e.target.value)} /></div>
            </div>
            <div className="field"><label>手机号</label><input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" maxLength={11} /></div>
          </>
        )}
        <div className="field"><label>账号 *</label><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="3-20 位字母数字下划线" /></div>
        <div className="field"><label>密码 *</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="至少 6 位" /></div>
        {mode === 'register' && questions.map((q, i) => (
          <div className="field" key={i}>
            <label>{q}</label>
            <input value={answers[i] || ''} onChange={(e) => { const next = [...answers]; next[i] = e.target.value; setAnswers(next); }} />
          </div>
        ))}
        {mode === 'login'
          ? <button className="btn block" onClick={login}>登录</button>
          : <button className="btn block" onClick={register}>提交注册（需审核）</button>}
      </div>
    </div>
  );
}
