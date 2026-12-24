'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function RegisterLeaderPage() {
  const [token, setToken] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('token') || '';
    setToken(t);
  }, []);

  async function submit() {
    setError(''); setMsg('');
    const res = await fetch('/api/auth/register-leader', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, username, password, name, phone }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d.error || '注册失败');
    setMsg(d.message || '注册成功，等待董事审核');
  }

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand"><div className="logo">📝</div><div><h1>团长注册</h1><p>需邀请链接，注册后由董事审核</p></div></div>
        <div className="top-links"><Link href="/">返回菜单</Link></div>
      </div>
      {!token && <div className="error">缺少邀请 token，请使用完整的邀请链接打开本页。</div>}
      {msg && <div className="notice">{msg}</div>}
      {error && <div className="error">{error}</div>}
      <div className="card">
        <div className="field"><label>邀请 token</label><input value={token} onChange={(e) => setToken(e.target.value)} /></div>
        <div className="field"><label>姓名</label><input value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label>手机号</label><input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" maxLength={11} /></div>
        <div className="field"><label>账号 *</label><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="3-20 位字母数字下划线" /></div>
        <div className="field"><label>密码 *</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="至少 6 位" /></div>
        <button className="btn block" onClick={submit}>提交注册</button>
      </div>
    </div>
  );
}
