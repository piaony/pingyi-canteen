'use client';

import { useState } from 'react';
import Link from 'next/link';
import BottomNav from '@/components/BottomNav';

export default function SubmitPage() {
  const [type, setType] = useState<'student' | 'merchant'>('student');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [content, setContent] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(''); setMsg('');
    if (!content.trim()) return setError('请填写内容');
    if (type === 'merchant' && !name.trim()) return setError('请填写店名');
    setBusy(true);
    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, name, contact, content }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || '提交失败');
      setMsg(type === 'student' ? '投稿成功，团长会看到你的想吃的～' : '提交成功，团长会联系你');
      setContent(''); setName(''); setContact('');
    } catch (e) { setError(e instanceof Error ? e.message : '提交失败'); }
    finally { setBusy(false); }
  }

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand"><div className="logo">📝</div><div><h1>投稿 / 商家入驻</h1><p>想吃的、想加入的都可以提</p></div></div>
        <div className="top-links"><Link href="/me/">返回我的</Link></div>
      </div>
      <div className="tabs-admin" style={{ marginBottom: 10 }}>
        <button className={type === 'student' ? 'active' : ''} onClick={() => { setType('student'); setError(''); setMsg(''); }}>学生投稿想吃的</button>
        <button className={type === 'merchant' ? 'active' : ''} onClick={() => { setType('merchant'); setError(''); setMsg(''); }}>商家入驻</button>
      </div>
      {msg && <div className="notice">{msg}</div>}
      {error && <div className="error">{error}</div>}
      <div className="card">
        {type === 'merchant' && (
          <div className="field"><label>店名 *</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="如 老王烧烤" /></div>
        )}
        {type === 'student' && (
          <div className="field"><label>昵称（选填）</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="不用真名也行" /></div>
        )}
        <div className="field"><label>{type === 'merchant' ? '联系人 / 电话 / 微信' : '联系方式（选填）'}</label><input value={contact} onChange={(e) => setContact(e.target.value)} placeholder={type === 'merchant' ? '方便团长联系你' : '微信或手机号'} /></div>
        <div className="field">
          <label>{type === 'merchant' ? '想加入的吃的 / 菜单介绍 *' : '想吃什么 *'}</label>
          <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder={type === 'merchant' ? '店名、主打菜品、价格、可配送时间…' : '比如：想吃烤冷面、柠檬鸡爪…'} maxLength={500} />
        </div>
        <button className="btn block" disabled={busy} onClick={submit}>{busy ? '提交中…' : '提交'}</button>
      </div>
      <BottomNav />
    </div>
  );
}
