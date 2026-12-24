export type Row = Record<string, string>;

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function findEOCD(dv: DataView): number {
  for (let i = dv.byteLength - 22; i >= Math.max(0, dv.byteLength - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) return i;
  }
  return -1;
}

export async function parseXlsx(file: File): Promise<Row[]> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer);
  const eocd = findEOCD(dv);
  if (eocd < 0) throw new Error('不是有效的 xlsx 文件');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const entries: Record<string, { offset: number; comp: number; method: number }> = {};
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const comp = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const offset = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.slice(p + 46, p + 46 + nameLen));
    entries[name] = { offset, comp, method };
    p += 46 + nameLen + extraLen + commentLen;
  }
  async function readEntry(name: string): Promise<string | null> {
    const e = entries[name];
    if (!e) return null;
    const nameLen = dv.getUint16(e.offset + 26, true);
    const extraLen = dv.getUint16(e.offset + 28, true);
    const start = e.offset + 30 + nameLen + extraLen;
    const data = buf.slice(start, start + e.comp);
    const out = e.method === 8 ? await inflateRaw(data) : data;
    return new TextDecoder().decode(out);
  }

  const shared: string[] = [];
  const ss = await readEntry('xl/sharedStrings.xml');
  if (ss) {
    const doc = new DOMParser().parseFromString(ss, 'application/xml');
    for (const si of Array.from(doc.getElementsByTagName('si'))) {
      shared.push(Array.from(si.getElementsByTagName('t')).map((t) => t.textContent || '').join(''));
    }
  }
  const sheetName = Object.keys(entries).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k));
  if (!sheetName) throw new Error('xlsx 中没有找到工作表');
  const sheetXml = await readEntry(sheetName);
  const doc = new DOMParser().parseFromString(sheetXml || '', 'application/xml');
  const rows: Row[] = [];
  for (const row of Array.from(doc.getElementsByTagName('row'))) {
    const d: Row = {};
    for (const c of Array.from(row.getElementsByTagName('c'))) {
      const ref = c.getAttribute('r') || '';
      const col = ref.replace(/[0-9]/g, '');
      const t = c.getAttribute('t');
      let val = '';
      if (t === 's') {
        const v = c.getElementsByTagName('v')[0];
        val = shared[Number(v?.textContent || 0)] || '';
      } else if (t === 'inlineStr') {
        val = c.getElementsByTagName('t')[0]?.textContent || '';
      } else {
        val = c.getElementsByTagName('v')[0]?.textContent || '';
      }
      if (val.trim()) d[col] = val.trim();
    }
    if (Object.keys(d).length) rows.push(d);
  }
  return rows;
}

export function parseCSV(text: string): Row[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const rows: Row[] = [];
  const cols = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const line of lines) {
    const cells: string[] = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
      else if (ch === ',' && !inQ) { cells.push(cur); cur = ''; }
      else cur += ch;
    }
    cells.push(cur);
    const d: Row = {};
    cells.forEach((v, i) => { if (v.trim()) d[cols[i] || String(i)] = v.trim(); });
    if (Object.keys(d).length) rows.push(d);
  }
  return rows;
}

export interface ImportedProduct {
  id: string;
  name: string;
  category: string;
  merchantId: string;
  price: number;
  spec: string;
  stock: number;
  active: boolean;
  sort: number;
  emoji: string;
  slots: string[];
  options?: { name: string; choices: { label: string; price: number }[] }[];
  flavors?: string[];
}

export function rowsToMenu(rows: Row[], slotLabels: string[]) {
  const header = rows.find((r) => Object.values(r).some((v) => v.includes('价格')));
  const findCol = (kw: string[]) => {
    if (!header) return '';
    const hit = Object.entries(header).find(([, v]) => kw.some((k) => v.includes(k)));
    return hit ? hit[0] : '';
  };
  const colB = findCol(['商家']) || 'B';
  const colC = findCol(['分类']) || 'C';
  const colD = findCol(['描述']) || 'D';
  const colE = findCol(['规格', 'SKU']) || 'E';
  const colF = findCol(['价格']) || 'F';

  let merchant = '';
  let category = '';
  let desc = '';
  const merchants: { id: string; name: string; emoji: string; desc: string; active: boolean; sort: number }[] = [];
  const merchantId = new Map<string, string>();
  const products: ImportedProduct[] = [];
  let seq = 0;

  const ensureMerchant = (name: string, d: string) => {
    if (!merchantId.has(name)) {
      const id = `m-${merchantId.size + 1}`;
      merchantId.set(name, id);
      merchants.push({ id, name, emoji: '🏪', desc: d || '', active: true, sort: merchants.length + 1 });
    }
    return merchantId.get(name)!;
  };

  const addOpt = (prod: ImportedProduct, oname: string, label: string, price: number) => {
    if (!prod.options?.length) prod.options = [{ name: oname, choices: [] }];
    const opt = prod.options[0];
    if (!opt.choices.some((c) => c.label === label)) opt.choices.push({ label, price });
  };

  for (const r of rows) {
    const b = r[colB] || '';
    const c = r[colC] || '';
    const d = r[colD] || '';
    const e = r[colE] || '';
    const f = r[colF] || '';
    if (b) { merchant = b; category = ''; desc = d; }
    if (c) category = c;
    if (!e || !f) continue;
    let price = Number(f.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(price) || price <= 0) {
      const m = f.match(/([0-9.]+)\s*-\s*([0-9.]+)/);
      if (!m) continue;
      price = Number(m[1]);
    }
    const mid = ensureMerchant(merchant, desc);
    const base = { merchantId: mid, category: category || merchant, slots: slotLabels, stock: 50, active: true };

    const mSize = e.match(/^(.+?)（(中份|大份|超大份|小份|6寸|9寸|中杯|大杯)）$/);
    if (mSize) {
      const isShake = merchant.includes('炒酸奶');
      const baseName = isShake ? '厚切炒酸奶' : mSize[1];
      const size = mSize[2];
      const oname = ['中杯', '大杯'].includes(size) ? '杯型' : '份量';
      let prod = products.find((p) => p.merchantId === mid && p.name === baseName && p.options?.length);
      if (!prod) {
        prod = { ...base, id: `p-${++seq}`, name: baseName, price, spec: '', emoji: '🍧', sort: seq, options: [{ name: oname, choices: [] }] };
        if (isShake) prod.flavors = [];
        products.push(prod);
      }
      addOpt(prod, oname, size, price);
      if (isShake && prod.flavors && !prod.flavors.includes(mSize[1])) prod.flavors.push(mSize[1]);
      continue;
    }
    const mWeight = e.match(/^(.+?)-(100g|150g)$/);
    if (mWeight) {
      const baseName = '冷萃酸奶罐罐';
      let prod = products.find((p) => p.merchantId === mid && p.name === baseName);
      if (!prod) {
        prod = { ...base, id: `p-${++seq}`, name: baseName, price, spec: '', emoji: '🥛', sort: seq, options: [{ name: '规格', choices: [] }], flavors: [] };
        products.push(prod);
      }
      addOpt(prod, '规格', mWeight[2], price);
      if (!prod.flavors!.includes(mWeight[1])) prod.flavors!.push(mWeight[1]);
      continue;
    }
    const key = `${mid}|${e}|${price}`;
    if (products.some((p) => `${p.merchantId}|${p.name}|${p.price}` === key)) continue;
    products.push({ ...base, id: `p-${++seq}`, name: e, price, spec: '', emoji: '🍽️', sort: seq });
  }

  for (const p of products) {
    if (p.options?.length) p.price = Math.min(...p.options[0].choices.map((c) => c.price));
  }
  return { merchants, products };
}
