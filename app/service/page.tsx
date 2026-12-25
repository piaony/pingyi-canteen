'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ServiceModule } from '@/lib/types';

export default function ServicePage() {
  const [sv, setSv] = useState<ServiceModule | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id') || '';
    fetch('/api/services')
      .then((r) => r.json())
      .then((d) => {
        const list: ServiceModule[] = d.services || [];
        setSv(list.find((s) => s.id === id) || null);
      })
      .catch(() => setSv(null))
      .finally(() => setLoaded(true));
  }, []);

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand"><div className="logo">🧩</div><div><h1>校园服务</h1><p>{sv?.name || ''}</p></div></div>
        <div className="top-links"><Link href="/">返回首页</Link></div>
      </div>
      {!loaded ? (
        <div className="empty">加载中…</div>
      ) : !sv ? (
        <div className="empty">没有找到这个服务<div style={{ marginTop: 14 }}><Link className="btn" href="/">返回首页</Link></div></div>
      ) : (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {sv.image && !sv.emoji ? null : <div className="merchant-logo">{sv.emoji || '✨'}</div>}
            <div>
              <h2 style={{ margin: 0, fontSize: 19 }}>{sv.name}</h2>
              {sv.desc && <div className="muted" style={{ marginTop: 4 }}>{sv.desc}</div>}
            </div>
          </div>
          {sv.content && (
            <div style={{ marginTop: 14, fontSize: 14, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{sv.content}</div>
          )}
          {sv.image && <img src={`/api/file?id=${sv.image}`} alt={sv.name} style={{ width: '100%', borderRadius: 12, marginTop: 14 }} />}
          {sv.link && (
            <a className="btn block" style={{ marginTop: 16 }} href={sv.link} target="_blank" rel="noreferrer">打开链接</a>
          )}
        </div>
      )}
    </div>
  );
}
