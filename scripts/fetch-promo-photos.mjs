#!/usr/bin/env node
/**
 * Tải ảnh NGƯỜI THẬT đang nghe nhạc (giấy phép mở) về public/promo/ để làm banner & poster.
 * Nguồn: Openverse (https://openverse.org) — chỉ lấy CC0 / Public Domain / CC BY (có ghi công).
 *
 * Chạy:  npm run promo:photos           (cần internet, không cần API key)
 *        npm run promo:photos -- --force (tải lại, ghi đè)
 *
 * Kết quả:
 *   public/promo/hero.jpg      ảnh banner trang chủ (ngang)
 *   public/promo/poster-1.jpg  ảnh cho poster
 *   public/promo/poster-2.jpg
 *   public/promo/credits.json  ghi công tác giả (app tự hiển thị dưới banner)
 *   public/promo/CREDITS.md    bản đọc được
 *
 * Ảnh có người: nếu dùng cho mục đích thương mại, hãy tự kiểm tra lại giấy phép và
 * quyền hình ảnh của người trong ảnh. Muốn chọn ảnh khác, chỉ cần chép file của bạn đè lên hero.jpg.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'promo');
const force = process.argv.includes('--force');

const SLOTS = [
  { file: 'hero.jpg', queries: ['person listening to music headphones', 'woman headphones music city', 'man listening music headphones street'], aspect: 'wide' },
  { file: 'poster-1.jpg', queries: ['young woman listening music headphones smile', 'girl headphones music outdoors'], aspect: 'tall' },
  { file: 'poster-2.jpg', queries: ['young man listening music earphones', 'friends sharing earphones music'], aspect: 'tall' },
];

const UA = 'MUNICTRIS-promo-fetch/1.0 (+personal project)';

async function search(q, aspect) {
  const url = new URL('https://api.openverse.org/v1/images/');
  url.searchParams.set('q', q);
  url.searchParams.set('license', 'cc0,pdm,by');
  url.searchParams.set('category', 'photograph');
  url.searchParams.set('aspect_ratio', aspect);
  url.searchParams.set('size', 'large');
  url.searchParams.set('mature', 'false');
  url.searchParams.set('page_size', '12');
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Openverse HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
}

async function download(url, dest) {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get('content-type') || '';
  if (!type.startsWith('image/')) throw new Error(`không phải ảnh (${type})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 30_000) throw new Error('ảnh quá nhỏ');
  await fs.writeFile(dest, buf);
  return buf.length;
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

await fs.mkdir(outDir, { recursive: true });
const creditsPath = path.join(outDir, 'credits.json');
let credits = {};
try {
  credits = JSON.parse(await fs.readFile(creditsPath, 'utf8'));
} catch {
  /* chưa có */
}

const used = new Set(Object.values(credits).map((c) => c.id));

for (const slot of SLOTS) {
  const dest = path.join(outDir, slot.file);
  if (!force && (await exists(dest))) {
    console.log(`= ${slot.file} đã có, bỏ qua (dùng --force để tải lại)`);
    continue;
  }
  let done = false;
  for (const q of slot.queries) {
    if (done) break;
    let results = [];
    try {
      results = await search(q, slot.aspect);
    } catch (err) {
      console.warn(`! tìm "${q}" lỗi: ${err.message}`);
      continue;
    }
    for (const r of results) {
      if (!r?.url || used.has(r.id)) continue;
      try {
        const size = await download(r.url, dest);
        credits[slot.file] = {
          id: r.id,
          title: r.title || '',
          creator: r.creator || 'Unknown',
          license: `${String(r.license || '').toUpperCase()}${r.license_version ? ' ' + r.license_version : ''}`,
          licenseUrl: r.license_url || '',
          source: r.foreign_landing_url || r.url,
          attribution: r.attribution || '',
        };
        used.add(r.id);
        console.log(`+ ${slot.file} (${Math.round(size / 1024)} KB) — ${r.creator || 'Unknown'} · ${credits[slot.file].license}`);
        done = true;
        break;
      } catch (err) {
        console.warn(`  bỏ qua một ảnh: ${err.message}`);
      }
    }
  }
  if (!done) console.warn(`! Không tải được ${slot.file}. Bạn có thể tự chép một ảnh vào public/promo/${slot.file}`);
}

await fs.writeFile(creditsPath, JSON.stringify(credits, null, 2) + '\n');
const md = [
  '# Ghi công ảnh',
  '',
  'Ảnh trong thư mục này tải từ Openverse theo giấy phép mở. Giữ nguyên ghi công khi đăng công khai.',
  '',
  ...Object.entries(credits).map(
    ([file, c]) =>
      `- **${file}** — ${c.title || 'Không tên'} · ${c.creator} · ${c.license}${c.licenseUrl ? ` (${c.licenseUrl})` : ''} · ${c.source}`,
  ),
  '',
].join('\n');
await fs.writeFile(path.join(outDir, 'CREDITS.md'), md);
console.log('Xong. Mở lại app để thấy ảnh mới.');
