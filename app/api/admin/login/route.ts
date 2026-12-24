import { cookies } from 'next/headers';
import { adminToken, checkPassword, cookieName } from '@/lib/auth';
import { json, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!checkPassword(String(body.password || ''))) return fail('口令不正确', 401);
  const c = await cookies();
  c.set(cookieName(), adminToken(), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return json({ ok: true });
}
