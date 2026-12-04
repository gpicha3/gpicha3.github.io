// ตัวละครของ Alpha (Alpha · Penny · Iris = ชื่อตามห้อง): ลูกบอลไล่สี + ตาสีขาว · 1 ห้องแชต = 1 ตัว (general / money / projects)
// ตั้งค่าได้ที่หน้าตั้งค่าของ Alpha (สี · ดวงตา · ลอย · กะพริบ)
// เก็บที่ localStorage "alpha.character" (เครื่องนี้) และส่งไปเก็บบน PC (repo alpha → data/character.json)
// ผ่าน /api/character ให้หน้าแชตใช้ค่าเดียวกัน · PC ปิดอยู่ก็ยังใช้ค่าบนเครื่องได้
// หน้าแชต (repo alpha → app/bot.js) มีตารางสี/ตาชุดเดียวกัน ถ้าแก้ตรงนี้ให้แก้ที่นั่นด้วย

export const KEY = 'alpha.character';
export const ROOMS = [
  { id: 'general', name: 'Alpha · ทั่วไป', desc: 'คุยทุกเรื่อง' },
  { id: 'money', name: 'Penny · การเงิน', desc: 'งบ · ผ่อน · จด' },
  { id: 'projects', name: 'Iris · โปรเจกต์', desc: 'โค้ด · ไอเดีย' },
];
// [ชื่อ, ไฮไลต์, สีหลัก, สีรอง, สีล่าง]
export const PALETTES = [
  ['ชมพูม่วง', '#F9A8D4', '#C026D3', '#8B5CF6', '#FB923C'],
  ['มรกต', '#A7F3D0', '#059669', '#14B8A6', '#FACC15'],
  ['ฟ้าคราม', '#BAE6FD', '#4F46E5', '#22D3EE', '#A78BFA'],
  ['พีช', '#FED7AA', '#F97316', '#F43F5E', '#FDE047'],
  ['ลาเวนเดอร์', '#E9D5FF', '#7C3AED', '#C084FC', '#60A5FA'],
  ['มินต์', '#CCFBF1', '#0EA5E9', '#2DD4BF', '#818CF8'],
];
export const EYES = {
  round: { name: 'กลม', svg: '<circle cx="35" cy="47" r="10.5"/><circle cx="65" cy="47" r="10.5"/>' },
  oval: { name: 'รี', svg: '<ellipse cx="35" cy="47" rx="8" ry="13"/><ellipse cx="65" cy="47" rx="8" ry="13"/>' },
  smile: { name: 'ยิ้ม', svg: '<path d="M24 52q11-16 22 0M54 52q11-16 22 0" style="fill:none;stroke:#fff;stroke-width:7.5;stroke-linecap:round"/>' },
};
// ตัวละครแบบแบน v4 📌 (5 ธ.ค. 2026 · #88): สีเรียบ ตาเป็นขีดมนสองขีด · เลือกทรง (s) และสี (c) ต่อห้อง
// [ชื่อ, svg ตัว ({c} = สี), จุดกลางตา x, y, องศาเอียงตา] · ตารางเดียวกับ repo alpha → app/bot.js (ต้องตรงกัน)
export const SHAPES = {
  round: ['กลม', '<circle cx="50" cy="52" r="40" fill="{c}"/>', 50, 46, -8],
  pill: ['แคปซูล', '<rect x="6" y="28" width="88" height="50" rx="25" fill="{c}"/>', 52, 53, 10],
  drop: ['หยดน้ำ', '<path fill="{c}" d="M80 12C82 38 90 50 90 63C90 82 74 94 53 94C32 94 15 80 15 59C15 35 40 18 80 12Z"/>', 50, 62, -12],
  tri: ['สามเหลี่ยม', '<path fill="{c}" d="M50 9C56 9 60 15 64 23L91 77C96 88 89 94 77 94H23C11 94 4 88 9 77L36 23C40 15 44 9 50 9Z"/>', 50, 66, 0],
  cloud: ['ก้อนเมฆ', '<g fill="{c}"><circle cx="30" cy="58" r="23"/><circle cx="70" cy="58" r="23"/><circle cx="50" cy="38" r="25"/><circle cx="50" cy="68" r="24"/></g>', 50, 58, 6],
  flower: ['ดอกไม้', '<g fill="{c}"><circle cx="50" cy="28" r="21"/><circle cx="72" cy="50" r="21"/><circle cx="50" cy="72" r="21"/><circle cx="28" cy="50" r="21"/><circle cx="50" cy="50" r="22"/></g>', 50, 50, -6],
  squircle: ['สี่เหลี่ยมมน', '<rect x="12" y="12" width="76" height="80" rx="28" fill="{c}"/>', 50, 54, 0],
  hex: ['หกเหลี่ยม', '<polygon points="50,16 81,33 81,69 50,86 19,69 19,33" fill="{c}" stroke="{c}" stroke-width="16" stroke-linejoin="round"/>', 56, 56, 14],
};
export const COLORS = ['#8E5CF7', '#12B5A0', '#1E7BF2', '#F2389B', '#F0283E', '#FF6A1A', '#FF9A1F', '#FFC21F', '#8A5A3B', '#F2F2F2'];
const HEX = /^#[0-9a-f]{6}$/i;
export const DEFAULTS = {
  general: { p: 0, e: 'round', s: 'round', c: '#FF6A1A' },
  money: { p: 1, e: 'round', s: 'squircle', c: '#12B5A0' },
  projects: { p: 4, e: 'round', s: 'cloud', c: '#8E5CF7' },   // ม่วง (29 พ.ย. 2026)
  float: true,
  blink: true,
};

const clean = (c) => {
  const out = { float: c?.float !== false, blink: c?.blink !== false, at: Number(c?.at) || 0 };
  for (const r of ROOMS) {
    const v = c?.[r.id] || {};
    out[r.id] = {
      p: Number.isInteger(v.p) && PALETTES[v.p] ? v.p : DEFAULTS[r.id].p,
      e: EYES[v.e] ? v.e : DEFAULTS[r.id].e,
      s: SHAPES[v.s] ? v.s : DEFAULTS[r.id].s,
      c: HEX.test(v.c || '') ? v.c.toUpperCase() : DEFAULTS[r.id].c,
    };
  }
  return out;
};

export function load() {
  try { return clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return clean(null); }
}
export function save(cfg, { touch = true } = {}) {
  const c = clean(cfg);
  if (touch) c.at = Date.now(); // เวลาแก้ล่าสุด: ใช้ตัดสินว่าค่าบนเครื่องหรือบน PC ใหม่กว่า
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* storage unavailable */ }
  return c;
}

// HTML ของตัวละคร 1 ตัว · cls เพิ่มคลาสขนาด/ตำแหน่ง เช่น "me-bot float" · o.mood = 'happy' (ตา ^^) · o.shape/o.color = ดูตัวอย่าง
export function bot(room, cfg = load(), cls = '', o = {}) {
  const c = { ...(cfg[room] || DEFAULTS[room] || DEFAULTS.general) };
  if (o.shape) c.s = o.shape;
  if (o.color) c.c = o.color;
  const [, svg, ex, ey, tilt] = SHAPES[c.s] || SHAPES.round;
  const light = ['#F2F2F2', '#FFC21F'].includes(c.c);
  const eye = o.mood === 'happy'
    ? `<g fill="none" stroke="#15161A" stroke-width="5.5" stroke-linecap="round"><path d="M${ex - 17} ${ey + 3}q7-9 14 0"/><path d="M${ex + 3} ${ey + 3}q7-9 14 0"/></g>`
    : `<g transform="rotate(${tilt} ${ex} ${ey})"><g class="eyes" fill="#15161A"><rect x="${ex - 15}" y="${ey - 11}" width="9" height="22" rx="4.5"/><rect x="${ex + 6}" y="${ey - 11}" width="9" height="22" rx="4.5"/></g></g>`;
  return `<span class="bot flat ${cls}" data-room="${room}" data-shape="${c.s}" aria-hidden="true"><svg viewBox="0 0 100 100"${light ? ' style="filter:drop-shadow(0 0 .6px rgba(0,0,0,.45))"' : ''}><g class="br">${svg.replaceAll('{c}', c.c)}<g class="lk">${eye}</g></g></svg></span>`;
}
// ลอย/กะพริบ ปิดได้ทั้งแอป (คลาสบน <html>)
export function applyMotion(cfg = load()) {
  document.documentElement.classList.toggle('no-float', !cfg.float);
  document.documentElement.classList.toggle('no-blink', !cfg.blink);
}
// เปลี่ยนตัวละครที่แสดงอยู่ในหน้าแล้วทั้งหมด (หลังแก้ค่าที่หน้าตั้งค่า)
export function refreshAll(cfg = load()) {
  // ตัวที่วาดด้วย o (ตัวอย่างในหน้าตั้งค่า) มี data-keep ไม่ต้องวาดใหม่
  document.querySelectorAll('.bot[data-room]:not([data-keep])').forEach((el) => {
    const tmp = document.createElement('span');
    tmp.innerHTML = bot(el.dataset.room, cfg, [...el.classList].filter((k) => k !== 'bot').join(' '));
    el.replaceWith(tmp.firstElementChild);
  });
  applyMotion(cfg);
}

// ---------- เก็บบน PC (repo alpha) ----------
// ที่อยู่ PC มาจากหน้าแชต (localStorage "chat.url" เช่น https://pc.xxx.ts.net/app/) → /api/character
export function pcApi(path) {
  let u = '';
  try { u = localStorage.getItem('chat.url') || ''; } catch { /* ignore */ }
  if (!u) return null;
  try { return new URL(`/api/${path}`, u).href; } catch { return null; }
}
// ส่งค่าไปเก็บบน PC (text/plain = ไม่ต้องมี preflight) · PC ปิด = เก็บแค่บนเครื่องไปก่อน
export async function pushToPc(cfg) {
  const url = pcApi('character');
  if (!url) return false;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(clean(cfg)) });
    return r.ok;
  } catch { return false; }
}
// ซิงก์กับ PC: ค่าไหนแก้ทีหลังใช้ค่านั้น (PC ใหม่กว่า = จำไว้บนเครื่อง · เครื่องใหม่กว่า = ส่งขึ้น PC) · คืนค่าที่ใช้ตอนนี้
export async function syncWithPc() {
  const url = pcApi('character');
  if (!url) return null;
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return null;
    const remote = clean(await r.json());
    const local = load();
    if (remote.at > local.at) return save(remote, { touch: false });
    if (local.at > remote.at) pushToPc(local);
    return local;
  } catch { return null; }
}
