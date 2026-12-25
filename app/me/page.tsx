'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import BottomNav from '@/components/BottomNav';

export default function MePage() {
  const [contact, setContact] = useState('');
  useEffect(() => {
    fetch('/api/settings').then((r) => r.json()).then((d) => setContact(d.settings?.contact || '')).catch(() => {});
  }, []);
  function clearLocal() {
    if (!window.confirm('确定清除本机的购物车和常买记录吗？')) return;
    window.localStorage.removeItem('py_cart_v1');
    window.localStorage.removeItem('py_my_items');
    alert('已清除');
  }
  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand"><div className="logo">👤</div><div><h1>我的</h1><p>订单、送货员与本地记录</p></div></div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <Link className="btn block ghost" href="/orders/" style={{ marginBottom: 8 }}>我的订单</Link>
        <Link className="btn block ghost" href="/submit/" style={{ marginBottom: 8 }}>📝 投稿想吃的 / 商家入驻</Link>
        <Link className="btn block ghost" href="/rider/" style={{ marginBottom: 8 }}>注册 / 登录送货员</Link>
        <Link className="btn block ghost" href="/">返回菜单</Link>
      </div>
      {contact && (
        <div className="card" style={{ marginBottom: 10 }}>
          <b>联系团长</b>
          <div className="muted" style={{ marginTop: 6 }}>{contact}</div>
        </div>
      )}
      <div className="card">
        <b>本机记录</b>
        <p className="muted" style={{ marginTop: 6 }}>购物车和“常买”只保存在这台手机上，清除不影响订单数据。</p>
        <button className="btn small danger" onClick={clearLocal}>清除购物车和常买记录</button>
      </div>
      <BottomNav />
    </div>
  );
}
