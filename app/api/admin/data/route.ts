import { getStore } from '@/lib/store';
import { isAdmin } from '@/lib/auth';
import { json, fail, messageOf } from '@/lib/api';
import { buildSummary, orderStats } from '@/lib/summary';
import { nowHM } from '@/lib/time';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return fail('未登录', 401);
  try {
    const store = getStore();
    const [products, orders, settings] = await Promise.all([
      store.getProducts(true),
      store.getAllOrders(),
      store.getSettings(),
    ]);
    return json({
      products,
      orders,
      settings,
      summary: buildSummary(orders),
      stats: orderStats(orders),
      now: nowHM(),
    });
  } catch (e) {
    return fail(messageOf(e), 500);
  }
}
