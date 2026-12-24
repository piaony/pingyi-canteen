import crypto from 'node:crypto';
import { cookies } from 'next/headers';

const COOKIE = 'py_admin';

export function adminToken(): string {
  const pwd = process.env.ADMIN_PASSWORD || 'admin123';
  const salt = process.env.ADMIN_SECRET || 'pingyi-salt';
  return crypto.createHash('sha256').update(`${pwd}:${salt}`).digest('hex');
}

export function checkPassword(input: string): boolean {
  return input === (process.env.ADMIN_PASSWORD || 'admin123');
}

export async function isAdmin(): Promise<boolean> {
  const c = await cookies();
  return c.get(COOKIE)?.value === adminToken();
}

export function cookieName(): string {
  return COOKIE;
}
