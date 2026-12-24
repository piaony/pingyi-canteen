import { getStore } from './store';
import type { Settings } from './types';

export async function getSettingsSafe(): Promise<Settings> {
  try {
    return await getStore().getSettings();
  } catch {
    return { cutoff: '11:30', pickup: '12:10', pickupPoints: ['东门'], announcement: '', paused: false, qrUrl: '' };
  }
}
