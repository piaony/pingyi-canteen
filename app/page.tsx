import fs from 'node:fs';
import path from 'node:path';
import HomeClient, { type Snapshot } from './HomeClient';

export default function Page() {
  let initial: Snapshot | null = null;
  try {
    initial = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'snapshot.json'), 'utf8'));
  } catch {}
  return <HomeClient initial={initial} />;
}
