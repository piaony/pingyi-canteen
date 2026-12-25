import fs from 'node:fs';

const base = process.env.SNAPSHOT_BASE || 'https://pingyi-canteen.pages.dev';
async function get(path) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(base + path, { signal: AbortSignal.timeout(8000) });
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 800));
  }
  return null;
}
const boot = await get('/api/bootstrap');
let snap = null;
if (boot?.products) {
  snap = { products: boot.products, settings: boot.settings, merchants: boot.merchants, services: boot.services || [], sales: boot.sales || {} };
} else {
  const [p, s, m, h] = await Promise.all([get('/api/products'), get('/api/settings'), get('/api/merchants'), get('/api/hot')]);
  const sv = await get('/api/services');
  if (p && s && m) snap = { products: p.products || [], settings: s.settings || null, merchants: m.merchants || [], services: sv?.services || [], sales: h?.sales || {} };
}
if (snap) {
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/snapshot.json', JSON.stringify(snap));
  console.log('snapshot saved:', snap.products.length, 'products');
} else {
  console.log('snapshot skipped (network)');
}
