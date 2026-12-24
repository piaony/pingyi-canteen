import { getStore } from '@/lib/store';
import { isAdmin } from '@/lib/auth';
import { json, fail, messageOf } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!(await isAdmin())) return fail('未登录', 401);
  const body = await req.json().catch(() => ({}));
  const store = getStore();
  try {
    switch (body.action) {
      case 'order-status':
        return json({ order: await store.updateOrderStatus(body.id, body.status) });
      case 'settings':
        return json({ settings: await store.saveSettings(body.settings) });
      case 'product-save':
        return json({ product: await store.saveProduct(body.product) });
      case 'product-delete':
        await store.deleteProduct(body.id);
        return json({ ok: true });
      default:
        return fail('未知操作');
    }
  } catch (e) {
    return fail(messageOf(e), 400);
  }
}
