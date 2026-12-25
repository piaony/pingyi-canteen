'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const items = [
  { href: '/', label: '菜单', icon: '🍱' },
  { href: '/services/', label: '服务', icon: '🧩' },
  { href: '/orders/', label: '订单', icon: '📋' },
  { href: '/me/', label: '我的', icon: '👤' },
];

export default function BottomNav() {
  const path = usePathname() || '/';
  return (
    <nav className="bottomnav">
      {items.map((it) => {
        const active = it.href === '/' ? path === '/' : path.startsWith(it.href.replace(/\/$/, ''));
        return (
          <Link key={it.href} href={it.href} className={active ? 'active' : ''}>
            <span>{it.icon}</span>
            <em>{it.label}</em>
          </Link>
        );
      })}
    </nav>
  );
}
