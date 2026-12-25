'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cartCount, loadCart } from '@/lib/cart';

const items = [
  { href: '/', label: '菜单', icon: '🍱' },
  { href: '/cart/', label: '购物车', icon: '🛒' },
  { href: '/orders/', label: '订单', icon: '📋' },
  { href: '/me/', label: '我的', icon: '👤' },
];

export default function BottomNav() {
  const path = usePathname() || '/';
  const [count, setCount] = useState(0);

  useEffect(() => {
    const update = () => setCount(cartCount(loadCart()));
    update();
    window.addEventListener('py-cart-changed', update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener('py-cart-changed', update);
      window.removeEventListener('storage', update);
    };
  }, []);

  return (
    <nav className="bottomnav">
      {items.map((it) => {
        const active = it.href === '/' ? path === '/' : path.startsWith(it.href.replace(/\/$/, ''));
        return (
          <Link key={it.href} href={it.href} className={active ? 'active' : ''}>
            <span style={{ position: 'relative' }}>
              {it.icon}
              {it.label === '购物车' && count > 0 && <i className="nav-badge">{count}</i>}
            </span>
            <em>{it.label}</em>
          </Link>
        );
      })}
    </nav>
  );
}
