import type { Order } from './types';

export interface SummaryRow {
  productId: string;
  name: string;
  qty: number;
  amount: number;
  notes: string[];
}

export function buildSummary(orders: Order[]): SummaryRow[] {
  const map = new Map<string, SummaryRow>();
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    for (const it of o.items) {
      const row = map.get(it.productId) ?? { productId: it.productId, name: it.name, qty: 0, amount: 0, notes: [] };
      row.qty += it.qty;
      row.amount = Math.round((row.amount + it.price * it.qty) * 100) / 100;
      if (it.note) row.notes.push(it.note);
      map.set(it.productId, row);
    }
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty);
}

export function orderStats(orders: Order[]) {
  const active = orders.filter((o) => o.status !== 'cancelled');
  return {
    total: active.length,
    pending: active.filter((o) => o.status === 'pending_payment').length,
    paid: active.filter((o) => o.status === 'paid').length,
    ready: active.filter((o) => o.status === 'ready').length,
    completed: active.filter((o) => o.status === 'completed').length,
    revenue: Math.round(active.reduce((s, o) => s + o.total, 0) * 100) / 100,
  };
}

export function toCSV(orders: Order[]): string {
  const head = ['订单号', '下单时间', '姓名', '班级', '取货点', '电话', '商品', '数量', '单价', '小计', '商品备注', '订单备注', '订单总价', '状态'];
  const rows: string[][] = [];
  for (const o of orders) {
    for (const it of o.items) {
      rows.push([
        o.code,
        new Date(o.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }),
        o.name,
        o.className,
        o.pickupPoint,
        o.phone,
        it.name,
        String(it.qty),
        String(it.price),
        String(it.price * it.qty),
        it.note ?? '',
        o.note ?? '',
        String(o.total),
        o.status,
      ]);
    }
  }
  const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
  return '\uFEFF' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}
