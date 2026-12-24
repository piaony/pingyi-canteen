import { getStore } from '@/lib/store';
import { json, fail, messageOf } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const products = await getStore().getProducts();
    return json({ products });
  } catch (e) {
    return fail(messageOf(e), 500);
  }
}
