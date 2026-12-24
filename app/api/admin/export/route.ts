import { getStore } from '@/lib/store';
import { isAdmin } from '@/lib/auth';
import { fail, messageOf } from '@/lib/api';
import { toCSV } from '@/lib/summary';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return fail('未登录', 401);
  try {
    const orders = await getStore().getAllOrders();
    const csv = toCSV(orders);
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="orders-${date}.csv"`,
      },
    });
  } catch (e) {
    return fail(messageOf(e), 500);
  }
}
