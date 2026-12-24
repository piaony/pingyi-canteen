export type Cart = Record<string, number>;

const KEY = 'py_cart_v1';

export function loadCart(): Cart {
  if (typeof window === 'undefined') return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    const out: Cart = {};
    for (const [k, v] of Object.entries(raw)) {
      const n = Number(v);
      if (Number.isInteger(n) && n > 0) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCart(cart: Cart): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEY, JSON.stringify(cart));
}

export function cartCount(cart: Cart): number {
  return Object.values(cart).reduce((a, b) => a + b, 0);
}

export function cartTotal(cart: Cart, priceOf: (id: string) => number): number {
  return Math.round(Object.entries(cart).reduce((s, [id, qty]) => s + priceOf(id) * qty, 0) * 100) / 100;
}
