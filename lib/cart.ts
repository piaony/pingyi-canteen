export interface CartEntry {
  productId: string;
  option: string;
  flavor: string;
  qty: number;
}
export type Cart = Record<string, CartEntry>;

const KEY = 'py_cart_v1';

export function entryKey(productId: string, option = '', flavor = ''): string {
  return `${productId}|${option}|${flavor}`;
}

export function loadCart(): Cart {
  if (typeof window === 'undefined') return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    const out: Cart = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'number') {
        const n = Number(v);
        if (Number.isInteger(n) && n > 0) out[entryKey(k)] = { productId: k, option: '', flavor: '', qty: n };
      } else if (v && typeof v === 'object') {
        const e = v as CartEntry;
        const n = Number(e.qty);
        if (e.productId && Number.isInteger(n) && n > 0) {
          out[entryKey(e.productId, e.option || '', e.flavor || '')] = { productId: e.productId, option: e.option || '', flavor: e.flavor || '', qty: n };
        }
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCart(cart: Cart): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEY, JSON.stringify(cart));
  window.dispatchEvent(new Event('py-cart-changed'));
}

export function cartCount(cart: Cart): number {
  return Object.values(cart).reduce((a, e) => a + e.qty, 0);
}

export function entryPrice(product: { price: number; options?: { choices: { label: string; price: number }[] }[] } | undefined, option: string): number {
  if (!product) return 0;
  if (product.options?.length) {
    const c = product.options[0].choices.find((x) => x.label === option);
    if (c) return c.price;
  }
  return product.price;
}
