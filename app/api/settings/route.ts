import { getSettingsSafe } from '@/lib/settings';
import { json } from '@/lib/api';
import { nowHM } from '@/lib/time';

export const dynamic = 'force-dynamic';

export async function GET() {
  const settings = await getSettingsSafe();
  return json({ settings, now: nowHM() });
}
