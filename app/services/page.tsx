'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ServiceModule } from '@/lib/types';
import BottomNav from '@/components/BottomNav';

export default function ServicesPage() {
  const [services, setServices] = useState<ServiceModule[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch('/api/services')
      .then((r) => r.json())
      .then((d) => setServices(d.services ?? []))
      .catch(() => setServices([]))
      .finally(() => setLoaded(true));
  }, []);

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand"><div className="logo">🧩</div><div><h1>校园服务</h1><p>现金换微信 · 充电宝 · 更多</p></div></div>
        <div className="top-links"><Link href="/">返回菜单</Link></div>
      </div>
      {!loaded ? (
        <div className="empty">加载中…</div>
      ) : services.length === 0 ? (
        <div className="empty">暂无服务，团长可在后台「服务模块」添加</div>
      ) : (
        <div className="grid">
          {services.map((sv) => (
            <Link key={sv.id} href={`/service/?id=${encodeURIComponent(sv.id)}`} className="card product" style={{ textDecoration: 'none' }}>
              <div className="emoji">{sv.emoji || '✨'}</div>
              <h3>{sv.name}</h3>
              <div className="spec">{sv.desc || ''}</div>
              <div className="stock" style={{ color: 'var(--brand-dark)' }}>查看详情 →</div>
            </Link>
          ))}
        </div>
      )}
      <BottomNav />
    </div>
  );
}
