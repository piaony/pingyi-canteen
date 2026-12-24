import { getStore } from '@/lib/store';
import { json, fail, messageOf } from '@/lib/api';
import { getSettingsSafe } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams.get('q') || '';
    const orders = await getStore().findOrders(q);
    const settings = await getSettingsSafe();
    return json({ orders, settings });
  } catch (e) {
    return fail(messageOf(e), 500);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const order = await getStore().createOrder({
      name: body.name,
      className: body.className,
      pickupPoint: body.pickupPoint,
      phone: body.phone,
      note: body.note,
      items: body.items,
    });
    return json({ order }, 201);
  } catch (e) {
    return fail(messageOf(e), 400);
  }
}
