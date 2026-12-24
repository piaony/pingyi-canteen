import { cookies } from 'next/headers';
import { cookieName } from '@/lib/auth';
import { json } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST() {
  const c = await cookies();
  c.delete(cookieName());
  return json({ ok: true });
}
