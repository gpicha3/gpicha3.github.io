// Hub: หน้าแรก (ธีม Soft Indigo) + หน้าซิงก์ + หน้ารายงาน + หน้าตั้งค่า
// ช่องสั่งงานบนหน้าแรกเอาออกแล้ว (บอสสั่งงานผ่านแชตแทน) · โค้ดจดรายรับรายจ่าย (log/*) ยังอยู่ ใช้ส่งรายการที่ค้างในคิว
import APPS from './config.js';
import { M, greeting } from './messages.js';
import { loadMessages, compose, wrap, render as renderLine, pickTease, teaseUsedToday, foodLevel } from './speech.js';
import { parseLog, iso } from './log/parse.js';
import { categorize, learnKey } from './log/categories.js';
import { openCard, closeCard, isOpen as cardOpen, setBusy, bindCard, isBig, openAsk } from './log/card.js';
import * as sheet from './log/sheet.js';
import { icon } from './icons.js';
import * as Char from './alpha-character.js';

// ประโยคพูด + ตารางคำ → หมวด ของการจดรายจ่าย: โหลดพร้อมกันเบื้องหลัง (index.html preload ไว้ตั้งแต่ต้น)
// หน้าแรกแสดงตัวเลขจาก cache ได้เลยโดยไม่ต้องรอ · ส่วนที่ต้องใช้ประโยค (อารมณ์ตัวละคร หน้าสรุป) รอ `ready`
let messagesReady = false;
let CATEGORY_TABLE = { categories: {}, guess: [] };
const ready = Promise.all([
  loadMessages(),
  fetch('/data/categoryWords.th.json').then((r) => r.json()).then((t) => { CATEGORY_TABLE = t; }).catch(() => {}),
]).then(() => { messagesReady = true; });

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CACHE_KEY = 'hub.cache.v1';     // ผลสรุปล่าสุดของแต่ละแอป (เปิดแล้วเห็นทันที)
const WELCOME_SESSION = 'hub.session'; // sessionStorage: มีแล้ว = แอปเปิดค้างอยู่ (กลับจากแอปลูก/พื้นหลัง) · ไม่มี = เพิ่งเปิดแอปใหม่ (cold start)
const PERF_KEY = 'hub.perf';          // เวลาโหลดล่าสุด 30 ครั้ง (ทุก request ไป Apps Script + สรุปของแต่ละแอป)
const TIMEOUT = 8000;                 // แอปไหนช้ากว่านี้ ใช้ข้อมูลล่าสุดไปก่อน
const WELCOME_MAX = 2200;
const WELCOME_V4 = 2600;              // v4 (#88): หน้า welcome แบบ mock ค้าง 2.6 วิ (แตะเพื่อข้ามได้) · ข้อมูลโหลดต่อเบื้องหลัง             // หน้า welcome ยาวสุด (มี cache) · ไม่มี cache เลยรอได้ถึง TIMEOUT
const LEVEL_RANK = { urgent: 0, soon: 1, info: 2 };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CHEV = '<svg class="chev" viewBox="0 0 8 14"><path d="M1.5 1.5L6.5 7l-5 5.5"/></svg>';

const store = {
  get(k, fb) { try { const v = localStorage.getItem(k); return v == null ? fb : JSON.parse(v); } catch { return fb; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};
/* ---------- จับเวลา: ทุก request ไป Apps Script + สรุปของแต่ละแอป (console + หน้าตั้งค่า) ---------- */
const session = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } },
};
const perf = store.get(PERF_KEY, []);
function logPerf(tag, ms, ok = true) {
  const entry = { tag, ms: Math.round(ms), ok, at: Date.now() };
  console.info(`[hub] ${tag} ${entry.ms}ms${ok ? '' : ' (failed)'}`);
  perf.push(entry);
  while (perf.length > 30) perf.shift();
  store.set(PERF_KEY, perf);
}
const appOfUrl = (url) => APPS.find((a) => { const s = a.setupKey && store.get(a.setupKey, null); return s?.url && url.startsWith(s.url); });
const nativeFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (!/^https:\/\/script\.google/.test(url) && !/\/mock\//.test(url)) return nativeFetch(input, init);
  const action = new URL(url, location.href).searchParams.get('action');
  const tag = `${appOfUrl(url)?.name || 'script'}${action ? ` ${action}` : ''}${init?.method === 'POST' ? ' POST' : ''}`;
  const t0 = performance.now();
  try {
    const res = await nativeFetch(input, init);
    logPerf(tag, performance.now() - t0, res.ok);
    return res;
  } catch (err) { logPerf(tag, performance.now() - t0, false); throw err; }
};
let firstNumbersAt = null;

// การตั้งค่าของ Alpha (ที่เดียว): paceMin = แจ้ง "ใช้เร็วกว่าแผน" เมื่อเกินกี่บาท
// tightPerDay / lowPerDay / overMid / overHigh = เกณฑ์เลือกระดับค่ากิน (ดู speech.js → foodLevel)
const SETTINGS_KEY = 'alpha.settings';
const DEFAULT_SETTINGS = { paceMin: 100, morningBrief: true, tightPerDay: 200, lowPerDay: 100, overMid: 300, overHigh: 1000, lateNightCutoffHour: 5 };
const settings = { ...DEFAULT_SETTINGS, ...store.get(SETTINGS_KEY, {}) };
const saveSettings = () => store.set(SETTINGS_KEY, settings);

// สถานะของแต่ละแอป: loading | ok | setup | error  (+ summary ล่าสุดจาก cache ถ้ามี)
const cache = store.get(CACHE_KEY, {});
const results = {};
for (const a of APPS) {
  if (!a.summary) continue;
  const c = cache[a.id];
  results[a.id] = { status: 'loading', summary: c?.summary || null, at: c?.at || null, error: null };
}
let syncing = false;
let syncedAt = null;

/* ---------- เวลา / ข้อความ ---------- */
const TH_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
function ago(ts) {
  if (!ts) return '';
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? 'เมื่อสักครู่' : m < 60 ? `${m} นาทีที่แล้ว` : m < 1440 ? `${Math.round(m / 60)} ชม.ที่แล้ว` : `${Math.round(m / 1440)} วันที่แล้ว`;
}
const clock = (d) => d.toTimeString().slice(0, 8);

/* ---------- แจ้งเตือนรวม ---------- */
function allAlerts() {
  const out = [];
  for (const a of APPS) {
    const r = results[a.id];
    if (!r?.summary || r.status === 'setup') continue;
    for (const al of r.summary.alerts || []) {
      if (al.kind === 'pace' && (Number(al.amount) || 0) < settings.paceMin) continue;
      out.push({ ...al, app: a });
    }
  }
  return out.sort((x, y) => (LEVEL_RANK[x.level] ?? 3) - (LEVEL_RANK[y.level] ?? 3)
    || String(x.dueDate || '9999').localeCompare(String(y.dueDate || '9999')));
}

/* ---------- หน้าแรก ---------- */
let charCfg = Char.load();
const APP_SHORT = { 'fuel-logger': 'Fuel', 'finance-app': 'Finance' };
const APP_ICON = { 'fuel-logger': 'gas-pump', 'finance-app': 'wallet' };
const APP_SIC = { 'fuel-logger': 'fuel', 'finance-app': 'wallet' };   // ไอคอนเส้นบน tab bar (SIC)
const APP_COLOR = { 'fuel-logger': 'var(--mint)', 'finance-app': 'var(--brand)', chat: 'var(--pink)' };
function renderHome() {
  const now = new Date();
  $('#greet').textContent = greeting(now);
  if (!$('#meBot').firstChild || $('#meBot').dataset.v !== String(charCfg.at)) {
    $('#meBot').innerHTML = Char.bot('general', charCfg);
    $('#briefBot').innerHTML = Char.bot('general', charCfg, 'float');
    $('#meBot').dataset.v = String(charCfg.at);
  }

  const anyError = Object.values(results).some((r) => r.status === 'error');
  const alerts = allAlerts();
  const urgent = alerts.filter((a) => a.level === 'urgent').length;
  const soon = alerts.filter((a) => a.level === 'soon').length;
  const hasData = Object.values(results).some((r) => r.summary);
  const H = M.headline;
  const status = urgent ? `<span class="u">${esc(H.urgent(urgent))}</span>${soon ? `${esc(H.join)}<span>${esc(H.soon(soon))}</span>` : ''}`
    : soon ? `<span>${esc(H.soon(soon))}</span>`
      : `<span>${esc(!hasData && syncing ? H.loading : hasData ? H.allGood : H.noData)}</span>`;
  $('#hello').innerHTML = `${esc(greeting(now).replace(/ค่ะ$/, ''))}บอส,<br>${status}`;
  // v4: วันที่ด้านบน + คำทักในกล่องคำพูดของน้อง Alpha
  $('#c4Date').textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#briefHi').textContent = `${greeting(now).replace(/ค่ะ$/, '')}บอส`;
  renderMore(alerts);

  // สรุปประจำวัน: หัวข้อ = ประโยคแรก · ที่เหลือแสดง 3 บรรทัด (เต็มใน popup)
  // #95 ข้อ 5 (7 ธ.ค. 2026): ระหว่างโหลด ตัวเลขยังเป็นของเก่าจาก cache → ไม่พูดตัวเลขเก่า ขึ้น "กำลังอัปเดต…" แทน
  // การ์ดตัวเลข (#sw) จางลงจนกว่าข้อมูลใหม่มาครบ
  const stale = syncing && Object.values(results).some((r) => r.status === 'loading');
  const lines = stale ? [] : briefLines();
  $('#brief').disabled = !lines.length;
  $('#briefTitle').textContent = lines[0] || (stale ? H.loading : syncing ? H.loading : hasData ? H.allGood : H.noData);
  $('#briefText').textContent = lines.slice(1).join(' ');
  $('#briefMore').hidden = lines.length < 2;
  $('#sw')?.classList.toggle('is-stale', stale);

  // แจ้งเตือน (ทุกเรื่อง เรียงด่วนก่อน) · รายการที่รวมหลายงวดแตะแล้วกาง · ยอดเตรียมวันเงินเข้าแสดงทุกบรรทัด
  $('#alertSec').hidden = !alerts.length;
  $('#alertCount').textContent = alerts.length ? `${alerts.length} เรื่อง` : '';
  $('#alerts').innerHTML = alerts.map(alertCard).join('');
  // แอปที่ยังไม่เชื่อม / โหลดไม่ได้เลย
  $('#offline').innerHTML = APPS.filter((a) => a.summary).map((a) => {
    const r = results[a.id];
    if (r.status === 'setup') return offlineRow(a, M.card.notSetTitle, M.card.notSetSub);
    if (r.status === 'error' && !r.summary) return offlineRow(a, M.card.errorTitle, r.error === 'unauthorized' ? M.card.errorBadToken : M.card.errorOther);
    return '';
  }).join('');

  renderTabbar(alerts);
  renderCards();
  if (messagesReady && !syncing && (hasData || anyError)) setEmotion(brief().emotion);
}

// ประโยคสรุป (ชุดเดียวกับหน้ารายงาน/เสียง) · ยังโหลดประโยคไม่เสร็จ = ใช้ข้อความแจ้งเตือนไปก่อน
function briefLines() {
  if (!messagesReady) return allAlerts().map((a) => a.text);
  const { items } = brief();
  const out = [];
  for (const it of items) {
    out.push(it.text);
    if (it.group) for (const sub of it.group.items) out.push(`– ${sub.text}`);
  }
  return out;
}

function alertCard(a) {
  const c = APP_COLOR[a.app.id] || 'var(--brand)';
  const payday = a.kind === 'payday' && a.lines?.length;
  const text = payday ? a.text.replace(/ ฿[\d,.]+/, '') : a.text;
  const inner = `<span class="lvl ${esc(a.level)}"></span>
    <span class="a-txt al-text"><b>${keep(text)}</b>${prepLines(a)}${a.dueDate && !payday ? `<small>${esc(a.dueDate)}</small>` : ''}</span>
    <span class="chip" style="--c:${c}">${esc(APP_SHORT[a.app.id] || a.app.name)}</span>${!payday && a.items?.length ? CARET : ''}`;
  if (payday) return `<div class="card alert prep-card">${inner}</div>`;
  if (a.items?.length) return `<div class="alert-wrap"><button type="button" class="card alert" data-toggle aria-expanded="false">${inner}</button>${subList(a)}</div>`;
  return `<a class="card alert" href="${esc(a.link || a.app.path)}">${inner}</a>`;
}
function offlineRow(a, title, sub) {
  return `<a class="offline-card" href="${esc(a.setupLink || a.path)}"><div><b>${esc(a.name)} · ${esc(title)}</b><small>${esc(sub)}</small></div><span class="pill">${esc(M.card.setupButton)}</span></a>`;
}

// แถบเมนูล่างกระจกลอย (แบบ finance-app): Home · Fuel · แชต · Finance · รายงาน (5 แท็บเท่ากัน แชตไม่ยกสูงแล้ว 📌 3 ธ.ค. 2026)
// แถบสี .tab-glider อยู่ใต้ Home (--i:0) · แตะ/ลากเลือกแท็บอื่น = แถบสีเลื่อนไปก่อนแล้วค่อยเปิดหน้า (tabDrag ข้างล่าง)
// ตัวเลขชมพู = แจ้งเตือนด่วน/ใกล้ถึงของแอปนั้น · จุดเขียวที่แชต = PC ออนไลน์
// More (v4): จำนวนงานทั้งหมด · เรื่องที่ต้องดู (แจ้งเตือน)
function renderMore(alerts = allAlerts()) {
  if (!$('#moreIcPages').firstChild) { $('#moreIcPages').innerHTML = sic('pages'); $('#moreIcTasks').innerHTML = sic('tasks'); $('#moreIcReport').innerHTML = sic('bell'); }
  $('#moreTasks').textContent = tasks?.total != null ? String(tasks.total) : 'Tasks';
  const top = alerts.filter((a) => a.level !== 'info')[0] || alerts[0];
  const m = top ? String(top.text).match(/฿[\d,.]+/) : null;
  $('#moreAlerts').textContent = top ? (m ? m[0] : String(alerts.length)) : '0';
  $('#moreAlertsSub').textContent = top ? String(top.text).replace(m ? m[0] : '', '').replace(/\s*·\s*$/, '').trim() : 'ไม่มีแจ้งเตือน';
  $('#moreReport').dataset.link = top ? (top.link || top.app?.path || '') : '';
}
function renderTabbar(alerts = allAlerts()) {
  const count = (id) => alerts.filter((a) => a.app.id === id && a.level !== 'info').length;
  const app = (id) => APPS.find((a) => a.id === id);
  const tab = (a) => {
    if (!a) return '';
    const n = count(a.id);
    return `<a class="tab" href="${esc(a.path)}" data-app="${esc(a.id)}">${sic(APP_SIC[a.id] || 'home')}<span>${esc(APP_SHORT[a.id] || a.name)}</span>${n ? `<i class="badge">${n}</i>` : ''}</a>`;
  };
  const chat = app('chat');
  $('#tabbar').innerHTML = `<i class="tab-glider" aria-hidden="true"></i>
    <a class="tab on" href="/" aria-current="page">${sic('home')}<span>Home</span></a>
    ${tab(app('fuel-logger'))}
    ${chat ? `<a class="tab" href="${esc(chat.path)}" data-app="chat">${sic('chat')}<span>แชต</span><i class="live-dot" ${chatOnline ? '' : 'hidden'}></i></a>` : ''}
    ${tab(app('finance-app'))}
    <button type="button" class="tab" data-report>${sic('chart')}<span>รายงาน</span></button>`;
  $('#tabbar').style.setProperty('--i', 0);
}
// แถบสีไปอยู่ใต้แท็บ i (ตัวหนังสือขาวตาม) · i = 0 คือ Home
function markTab(i) {
  const bar = $('#tabbar');
  bar.style.setProperty('--i', i);
  [...bar.querySelectorAll('.tab')].forEach((t, k) => t.classList.toggle('on', k === i));
}
// ไปตามแท็บ: แถบสีเลื่อนไปก่อน 180ms แล้วค่อยเปิดหน้า · รายงาน = เปิดหน้าซ้อนแล้วแถบกลับ Home
function goTab(t) {
  const tabs = [...$('#tabbar').querySelectorAll('.tab')];
  const i = tabs.indexOf(t);
  if (i <= 0) { markTab(0); return; }
  markTab(i);
  if (t.matches('[data-report]')) { openReport(); setTimeout(() => markTab(0), 450); return; }
  setTimeout(() => { location.href = t.getAttribute('href'); }, reduceMotion ? 0 : 180);
}
// แตะแท็บ: ใช้ goTab แทนลิงก์ปกติ (ข้ามถ้ากดค้างจนเปิดทางลัดไปแล้ว: pressFired)
$('#tabbar').addEventListener('click', (e) => {
  const t = e.target.closest('.tab');
  if (!t || pressFired) return;
  e.preventDefault();
  e.stopPropagation();
  goTab(t);
});
// ลากนิ้วไปตามแถบ (หลักการเดียวกับ dragSelect ใน finance-app/app.js): แถบสีตามนิ้ว ปล่อยที่แท็บไหนไปแท็บนั้น
(function tabDrag(el) {
  const START = 6; // ขยับเกินเท่านี้ = ลาก · น้อยกว่า = แตะปกติ
  let drag = null;
  let swallow = false;
  const geo = () => {
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const n = el.querySelectorAll('.tab').length;
    return { left: el.getBoundingClientRect().left + el.clientLeft + pad, slot: (el.clientWidth - pad * 2) / 5, n };
  };
  el.addEventListener('pointerdown', (e) => { if (!e.button) drag = { id: e.pointerId, x: e.clientX, moved: false }; });
  el.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.abs(e.clientX - drag.x) < START) return;
      drag.moved = true;
      cancelPress(); // ลากแล้วไม่นับเป็นกดค้างทางลัด
      el.classList.add('dragging');
      try { el.setPointerCapture(e.pointerId); } catch { /* ไม่รองรับก็ลากได้ */ }
    }
    const { left, slot, n } = geo();
    const pos = Math.max(0, Math.min(slot * (n - 1), e.clientX - left - slot / 2));
    el.style.setProperty('--x', `${pos}px`);
    drag.i = Math.round(pos / slot);
    markTab(drag.i);
  });
  const finish = (go) => {
    const i = drag?.i ?? 0;
    el.classList.remove('dragging');
    el.style.removeProperty('--x');
    drag = null;
    if (go) goTab(el.querySelectorAll('.tab')[i]); else markTab(0);
  };
  el.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) { drag = null; return; }
    swallow = true;
    setTimeout(() => { swallow = false; }, 300);
    finish(true);
  });
  el.addEventListener('pointercancel', () => { if (drag?.moved) finish(false); else drag = null; });
  el.addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
})($('#tabbar'));
// กลับมาหน้านี้ด้วยปุ่มย้อนกลับ (bfcache) → แถบสีกลับ Home
window.addEventListener('pageshow', () => markTab(0));

/* ---------- Alpha PC (#43): สถานะบอท + usage + ค่าคอม (จาก PC ผ่าน Tailscale: /api/hud · PC เก่ายังไม่มี /hud = ใช้ /api/usage) ---------- */
// PC ปิด / ไม่ได้ต่อ Tailscale = การ์ดเทา + จุดแดง และแสดงตัวเลขล่าสุดที่จำไว้ (ถ้ามี)
const USAGE_KEY = 'hub.usage';
const HUD_KEY = 'hub.hud';
let chatOnline = false;
let usage = store.get(USAGE_KEY, null);
let hud = store.get(HUD_KEY, null);
async function getJson(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ctl.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally { clearTimeout(t); }
}
async function loadUsage(quiet = false) {
  const url = Char.pcApi('hud');
  if (!url) { chatOnline = false; renderUsage(); return; }
  let u = null;
  try {
    const h = await getJson(url);
    hud = { ...h, at: Date.now() }; store.set(HUD_KEY, hud); u = h.usage;
    chatOnline = true;
  } catch {
    try { u = await getJson(Char.pcApi('usage')); chatOnline = true; } catch { chatOnline = false; }
  }
  if (u?.week || u?.fiveHour) { usage = { ...u, at: Date.now() }; store.set(USAGE_KEY, usage); }
  renderUsage();
  if (quiet) return;
  renderTabbar();
  if (!$('#settings').hidden) renderChatConn();
  // PC ออนไลน์: ดึงค่าตัวละครที่อาจตั้งจากเครื่องอื่น
  if (chatOnline) Char.syncWithPc().then((c) => { if (c && c.at !== charCfg.at) { charCfg = c; Char.refreshAll(c); renderHome(); } });
}
const PC_WHO = { general: 'Alpha', money: 'Penny', projects: 'Iris' };
const PC_STATE = { idle: ['ONLINE', 'พร้อมคุย'], working: ['WORKING', 'กำลังคิด / ทำงานอยู่'], waiting: ['WAITING', 'รออนุญาตที่ PC'], offline: ['OFFLINE', 'PC ปิดอยู่'] };
function resetText(w) {
  const reset = w?.resetsAt ? new Date(w.resetsAt) : null;
  if (!reset || !isFinite(reset)) return '';
  return reset - Date.now() < 86400000 ? reset.toTimeString().slice(0, 5) : `${TH_DAYS[reset.getDay()]} ${reset.getDate()}`;
}
function pcRing(v, label, txt) {
  const r = 19, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, Number(v) || 0));
  return `<span class="pcw-ring"><svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="${r}" class="tr"/>
    <circle cx="23" cy="23" r="${r}" class="val${p >= 85 ? ' hot' : ''}" stroke-dasharray="${(c * p / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 23 23)"/>
    <text x="23" y="24">${esc(txt)}</text></svg><small>${esc(label)}</small></span>`;
}
// การ์ด Usage แยก (เกจครึ่งวง Weekly / Session 5 ชม.) · กลับมา 📌 3 ธ.ค. 2026 (เดิมถูกรวมเข้า Alpha PC ตอน #43) · ข้อมูลเดียวกัน (hub.usage)
const ARC = 'M14 58A46 46 0 0 1 106 58';
function gauge(el, name, w, ico) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(w?.pct) || 0)));
  const reset = w?.resetsAt ? new Date(w.resetsAt) : null;
  const when = reset && isFinite(reset) ? (reset - Date.now() < 86400000 ? `รีเซ็ต ${reset.toTimeString().slice(0, 5)}` : `รีเซ็ต ${TH_DAYS[reset.getDay()]} ${reset.getDate()}`) : '';
  el.innerHTML = `<svg class="arc" viewBox="0 0 120 64" aria-hidden="true"><path class="track" d="${ARC}"/><path class="val" d="${ARC}" style="stroke-dashoffset:${(145 - (145 * pct) / 100).toFixed(1)}"/></svg>
    <span class="g-ico">${icon(ico)}</span><b>${esc(name)}</b><small>ใช้ไป ${pct}%${when ? ` · ${esc(when)}` : ''}</small>`;
  el.setAttribute('aria-label', `${name} ใช้ไป ${pct}%`);
}
function renderGauges() {
  const show = !!(usage?.week || usage?.fiveHour);
  $('#gaugeSec').hidden = !show;
  if (!show) return;
  gauge($('#gWeek'), 'Weekly', usage.week, 'bolt');
  gauge($('#gFive'), 'Session 5 ชม.', usage.fiveHour, 'clock');
  const reset = usage.week?.resetsAt ? new Date(usage.week.resetsAt) : null;
  const days = reset && isFinite(reset) ? Math.max(0, Math.ceil((reset - Date.now()) / 86400000)) : null;
  $('#gaugeReset').textContent = !chatOnline && usage.at ? `ข้อมูลเมื่อ ${ago(usage.at)}` : days != null ? `รีเซ็ตใน ${days} วัน` : '';
}
function renderUsage() {
  renderGauges();
  renderCards();
  $('#chatDot').hidden = !chatOnline;
  const show = !!(usage?.week || usage?.fiveHour || hud);
  $('#usage').hidden = !show;
  if (!show) return;
  const st = chatOnline ? (hud?.state || 'idle') : 'offline';
  const room = hud?.room || 'general';
  const [tag, sub] = PC_STATE[st] || PC_STATE.idle;
  const pc = chatOnline ? hud?.pc : null;
  // v4 (#88 · 5 ธ.ค. 2026) แบบ mock: การ์ดเตี้ยแถวเดียว แตะ = HUD เต็มจอ
  const ramPct = pc?.ram ? Math.round(pc.ram.used / pc.ram.total * 100) : null;
  const who = PC_WHO[room] || room;
  const doing = { idle: `${who} is ready`, working: `${who} is working`, waiting: `${who} is waiting at the PC`, offline: 'Alpha PC is offline' }[st] || `${who} is ready`;
  const hw = pc ? [pc.cpu?.pct != null ? `CPU ${Math.round(pc.cpu.pct)}%` : '', ramPct != null ? `RAM ${ramPct}%` : '', pc.gpu?.temp != null ? `${pc.gpu.temp}°` : ''].filter(Boolean).join(' · ')
    : !chatOnline && (hud?.at || usage?.at) ? `ข้อมูลเมื่อ ${ago(hud?.at || usage.at)}` : sub;
  const card = $('#pcw');
  card.className = `card c4-pc ${st}`;
  card.setAttribute('href', '/hud/');
  card.innerHTML = `<span class="c4-pc-bot">${Char.bot(room, charCfg)}</span><span class="sp"><b>${esc(doing)}</b><span><i></i>${esc(hw)}</span></span>${icon('chevron-right')}`;
  const reset = usage?.week?.resetsAt ? new Date(usage.week.resetsAt) : null;
  const days = reset && isFinite(reset) ? Math.max(0, Math.ceil((reset - Date.now()) / 86400000)) : null;
  $('#usageReset').textContent = '';
}

/* ---------- งานวันนี้ (จาก PC: /api/items/today → กล่อง Tasks) ---------- */
// PC ปิด = แสดงรายการล่าสุดที่จำไว้ + "ข้อมูลเมื่อ …" · ยังไม่ตั้ง chat.url = ซ่อนกล่อง
// งานหมวดเงิน PC ไม่ส่งชื่อมา (มีแค่จำนวน) เพราะหน้านี้จำข้อมูลไว้ในเครื่อง
const TASKS_KEY = 'hub.tasks';
let tasks = store.get(TASKS_KEY, null);
let tasksLive = false;
async function loadTasks() {
  const url = Char.pcApi('items/today');
  if (!url) { tasksLive = false; renderTasks(); return; }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ctl.signal });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    if (Array.isArray(j?.items)) { tasks = { ...j, at: Date.now() }; store.set(TASKS_KEY, tasks); tasksLive = true; }
  } catch { tasksLive = false; } finally { clearTimeout(t); }
  renderTasks();
}
const TASK_WHY = { overdue: 'Overdue', 'due today': 'Due today', today: 'Today', 'planned earlier': 'Planned earlier', 'due tomorrow': 'Due tomorrow', urgent: 'Urgent', 'this week': 'This week' };
function renderTasks() {
  queueMicrotask(renderCards);
  const sec = $('#taskSec');
  if (!Char.pcApi('items/today') || !tasks) { sec.hidden = true; return; }
  sec.hidden = false;
  const stale = !tasksLive && tasks.at;
  const more = tasks.total - tasks.items.length;
  $('#taskMeta').textContent = stale ? `ข้อมูลเมื่อ ${ago(tasks.at)}` : tasks.total ? `${tasks.total} งาน` : '';
  const row = (i) => `<span class="tk-row"><i class="tk-dot ${esc(i.status)}"></i><span class="tk-title">${esc(i.title)}</span>${i.star ? `<b class="tk-star">★</b>` : ''}<span class="tk-why ${i.why === 'overdue' ? 'bad' : ''}">${esc(TASK_WHY[i.why] || i.why)}</span></span>`;
  $('#taskCard').innerHTML = tasks.items.length
    ? `${tasks.items.map(row).join('')}<span class="tk-foot">${more > 0 ? `อีก ${more} งาน${tasks.money ? ` (เงิน ${tasks.money})` : ''} · ` : tasks.money ? `+ งานเงิน ${tasks.money} · ` : ''}ดูงานทั้งหมด ${CHEV}</span>`
    : `<span class="tk-empty">${tasks.money ? `มีงานเรื่องเงิน ${tasks.money} งาน` : 'วันนี้ยังไม่มีงานที่ plan หรือใกล้ due'}</span><span class="tk-foot">ดูงานทั้งหมด ${CHEV}</span>`;
}

// ---------- การ์ดตัวเลขใหญ่ปัดซ้ายขวา (v4 · #88 · 5 ธ.ค. 2026) ----------
// Money (finance facts) · Fuel (fuel facts + แจ้งเตือนรถ) · Usage (hub.usage) · Tasks (hub.tasks) · การ์ดไหนไม่มีข้อมูลไม่แสดง
const num = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
const segm = (p, n = 16) => { const k = Math.round(Math.max(0, Math.min(1, p)) * n); return `<span class="c4-seg" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < k ? 'on' : ''}" style="animation-delay:${i * 25}ms"></i>`).join('')}</span>`; };
// ไอคอนเส้นแบบ mock v4 (core.js) · ใช้บนหัวการ์ดและกล่อง More (5 ธ.ค. 2026)
const SIC = {
  wallet: '<path d="M4 7.5h14.5A1.5 1.5 0 0120 9v9.5A1.5 1.5 0 0118.5 20h-13A1.5 1.5 0 014 18.5z"/><path d="M4 7.5L15 4l1 3.5M16 14h.01"/>',
  fuel: '<path d="M5 20V5.5A1.5 1.5 0 016.5 4h7A1.5 1.5 0 0115 5.5V20M4 20h12M7.5 8h5"/><path d="M15 9h2a1.5 1.5 0 011.5 1.5V16a1.5 1.5 0 003 0V8l-3-3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  tasks: '<rect x="4.5" y="4.5" width="15" height="15" rx="4"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  pages: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5h4"/>',
  // 7 ธ.ค. 2026: ไอคอนเส้นชุดเดียวกับ mock v4 แทนไอคอนทึบ (tab bar · หน้าตั้งค่า · ปุ่มเสียง)
  home: '<path d="M4 11l8-6.5 8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>',
  chat: '<path d="M4.5 6.5a2 2 0 012-2h11a2 2 0 012 2v8a2 2 0 01-2 2H10l-4.5 3.5v-3.5h0a1 1 0 01-1-1z"/>',
  chart: '<path d="M5 19V10M10 19V5M15 19v-7M20 19v-4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/><path d="M12 7a5 5 0 010 10" opacity=".55"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  moon: '<path d="M19.5 14.5A8 8 0 019.5 4.5a8 8 0 1010 10z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.6 1.6 0 00-2.7 1.1V21a2 2 0 11-4 0v-.1A1.6 1.6 0 009 19.4a1.6 1.6 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1A1.6 1.6 0 003.3 14H3a2 2 0 110-4h.1A1.6 1.6 0 004.6 9a1.6 1.6 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1A1.6 1.6 0 009 4.6V3a2 2 0 114 0v.1a1.6 1.6 0 002.7 1.1l.1-.1a2 2 0 112.8 2.8l-.1.1A1.6 1.6 0 0019.4 9H21a2 2 0 110 4h-.1a1.6 1.6 0 00-1.5 1z"/>',
  app: '<rect x="4.5" y="4.5" width="15" height="15" rx="4.5"/><path d="M9.5 10.5h.01M14.5 10.5h.01M9.5 14.5c1.5 1.2 3.5 1.2 5 0"/>',
};
const sic = (n) => `<svg class="sic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SIC[n]}</svg>`;
const ick = (name, v) => `<span class="c4-ic" style="background:var(--ic-${v})">${SIC[name] ? sic(name) : icon(name)}</span>`;
let swPos = 0;
// สถานะแผนทั้งรอบ: ใช้ facts.status จาก finance-app (Calc.planStatus ตัวเดียวกับหน้า Finance) 📌 7 ธ.ค. 2026
// สำรองสำหรับ summary รุ่นเก่าที่ยังไม่มี status: เกินงบ → bad · ใช้ได้ต่อวัน < แผนต่อวัน → warn
function finStatus(f) {
  if (f.status) return f.status;
  if (f.over > 0) return 'bad';
  return f.dailyPlan && f.perDay < f.dailyPlan ? 'warn' : 'good';
}
function renderCards() {
  const sw = $('#sw');
  if (!sw) return;
  const app = (id) => APPS.find((a) => a.id === id);
  const out = [];
  const fin = results['finance-app']?.summary?.facts;
  if (fin && app('finance-app')) {
    const over = fin.over > 0;
    const stat = finStatus(fin);
    const perDay = Math.max(0, fin.perDay || 0);
    const plan = fin.dailyPlan || 0;
    const pace = plan ? Math.min(1, perDay / (plan * 1.5)) : 0;
    out.push(['Money', `<a class="c4-card" href="${esc(app('finance-app').path)}" aria-label="Money ${num(perDay)} บาทต่อวัน">
      <span class="c4-k">${ick('wallet', 'a')}Money<span class="c4-pill${stat !== 'good' ? ' bad' : ''}">${stat === 'bad' ? 'Over budget' : fin.daysToPayday === 0 ? 'Payday' : stat === 'warn' ? 'Over pace' : 'On plan'}</span></span>
      <b class="c4-n">${over ? '-' : ''}฿${num(over ? fin.over : perDay)}</b>
      <span class="c4-s">${over ? 'Over this cycle' : 'Per day until payday'} · payday in ${fin.daysToPayday} days</span>
      ${segm(pace)}<span class="c4-s sm">฿${num(fin.left)} left this cycle${plan ? ` · plan ฿${num(plan)}/day` : ''}</span></a>`]);
  }
  const fuel = results['fuel-logger']?.summary;
  if (fuel?.facts && app('fuel-logger')) {
    const f = fuel.facts;
    const next = (fuel.alerts || []).filter((a) => a.level !== 'info')[0] || (fuel.alerts || [])[0];
    const rem = (f.reminders || []).filter((r) => r.days != null).sort((a, b) => a.days - b.days)[0];
    out.push(['Fuel', `<a class="c4-card" href="${esc(app('fuel-logger').path)}" aria-label="Fuel ${f.kmPerL ? f.kmPerL.toFixed(1) : '-'} กิโลเมตรต่อลิตร">
      <span class="c4-k">${ick('fuel', 'b')}Fuel<span class="c4-pill${f.fuelLow ? ' bad' : ''}">${f.fuelLow ? 'Fill up soon' : esc(fuel.title || 'Car')}</span></span>
      <b class="c4-n">${f.kmPerL ? Number(f.kmPerL).toFixed(1) : '–'}<small>km/L</small></b>
      <span class="c4-s">Latest fill</span>
      ${rem ? segm(1 - Math.min(1, Math.max(0, rem.days) / 60), 12) : ''}<span class="c4-s sm">${next ? esc(next.text) : 'No car reminders'}</span></a>`]);
  }
  if (usage?.week || usage?.fiveHour) {
    const w = Math.round(Number(usage.week?.pct) || 0), h = Math.round(Number(usage.fiveHour?.pct) || 0);
    const reset = usage.week?.resetsAt ? new Date(usage.week.resetsAt) : null;
    const days = reset && isFinite(reset) ? Math.max(0, Math.ceil((reset - Date.now()) / 86400000)) : null;
    out.push(['Usage', `<a class="c4-card" href="/hud/" aria-label="Usage week ${w}% 5 hours ${h}%">
      <span class="c4-k">${ick('clock', 'c')}Usage<span class="c4-pill">${!chatOnline && usage.at ? `เมื่อ ${esc(ago(usage.at))}` : days != null ? `Resets in ${days}d` : 'Claude'}</span></span>
      <span class="c4-u2"><span><b class="c4-n">${w}<small>%</small></b><span class="c4-s">Week</span>${segm(w / 100, 10)}</span>
      <span><b class="c4-n">${h}<small>%</small></b><span class="c4-s">5-hour</span>${segm(h / 100, 10)}</span></span></a>`]);
  }
  if (tasks && Char.pcApi('items/today')) {
    const items = tasks.items.slice(0, 3);
    out.push(['Tasks', `<a class="c4-card c4-today" href="/tasks/?tab=today" aria-label="Tasks ${tasks.total} งาน">
      <span class="c4-k">${ick('tasks', 'd')}Today<span class="c4-pill">${tasks.total} left</span></span>
      <b class="c4-n">${tasks.total}<small>${tasks.total === 1 ? 'task' : 'tasks'}</small></b>
      <span class="c4-tks">${items.length ? items.map((i) => `<span class="c4-tk"><i class="cb"></i><span class="t">${esc(i.title)}</span>${TASK_WHY[i.why] ? `<span class="c4-pill${i.why === 'overdue' ? ' bad' : ''}">${TASK_WHY[i.why]}</span>` : ''}</span>`).join('') : `<span class="c4-s">${tasks.money ? `งานเรื่องเงิน ${tasks.money} งาน` : 'วันนี้ยังไม่มีงานที่ plan'}</span>`}</span></a>`]);
  }
  $('#cardSec').hidden = !out.length;
  const sig = out.map((c) => c[1]).join('');
  if (sw.dataset.sig === sig) return;
  sw.dataset.sig = sig;
  sw.innerHTML = out.map((c) => c[1]).join('');
  swPos = Math.min(swPos, Math.max(0, out.length - 1));
  $('#swDots').innerHTML = out.length > 1 ? out.map(([n], i) => `<button type="button" class="${i === swPos ? 'on' : ''}" data-i="${i}" aria-label="ดูการ์ด ${n}"><i></i></button>`).join('') : '';
  if (swPos) sw.scrollLeft = sw.children[swPos].offsetLeft - sw.children[0].offsetLeft;
}
$('#sw')?.addEventListener('scroll', () => {
  const sw = $('#sw'), first = sw.children[0];
  if (!first) return;
  const i = Math.round(sw.scrollLeft / (first.offsetWidth + 12));
  if (i === swPos) return;
  swPos = i;
  $$('#swDots button').forEach((b, k) => b.classList.toggle('on', k === i));
}, { passive: true });
$('#swDots')?.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-i]'); if (!b) return;
  const sw = $('#sw'), c = sw.children[Number(b.dataset.i)];
  if (c) sw.scrollTo({ left: c.offsetLeft - sw.children[0].offsetLeft, behavior: reduceMotion ? 'auto' : 'smooth' });
});

// ตัวเลขกับหน่วยไม่แยกบรรทัด เช่น "อีก 2 วัน" ไม่ขาดเป็น "อีก 2 / วัน"
const keep = (t) => esc(t).replace(/ (\d[\d,.]*) (วัน|กม\.|บาท|รายการ)/g, '&nbsp;$1&nbsp;$2');
const exact = (n) => (Number.isInteger(n) ? n.toLocaleString('en-US') : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
// บรรทัดที่มีรายการย่อย (บิลบัตรเครดิต) แตะแล้วกางดูแต่ละรายการ
function prepLines(a) {
  if (a.kind !== 'payday' || !a.lines?.length) return '';
  const row = (l) => (l.items?.length
    ? `<button type="button" class="prep-row" data-prep-toggle aria-expanded="false"><i>${esc(l.label)}</i><b>${exact(l.amount)}</b></button>
      <span class="prep-sub" hidden>${l.items.map((it) => `<span><i>${esc(it.label)}</i><b>${exact(it.amount)}</b></span>`).join('')}</span>`
    : `<span class="prep-row"><i>${esc(l.label)}</i><b>${exact(l.amount)}</b></span>`);
  return `<span class="prep">${a.lines.map(row).join('')}
    ${a.lines.length > 1 ? `<span class="sum"><i>รวมที่ต้องเตรียม</i><b>${exact(a.total)}</b></span>` : ''}
    ${a.note ? `<em>${esc(a.note)}</em>` : ''}</span>`;
}
const CARET = '<svg class="caret" viewBox="0 0 14 8"><path d="M1.5 1.5L7 6.5l5.5-5"/></svg>';
function subList(a) {
  return `<div class="al-sub" hidden>${a.items.map((it) => `<a href="${esc(it.link || a.link || a.app.path)}"><span>${esc(it.text)}</span>${CHEV}</a>`).join('')}</div>`;
}

function appCard(a) {
  const icon = `<img src="${esc(a.icon)}" alt="" width="22" height="22" loading="lazy">`;
  if (!a.summary) {
    return `<a class="glass app wide" href="${esc(a.path)}"><span class="app-name">${icon}<span>${esc(a.name)}<small>${esc(a.desc)}</small></span></span>${CHEV}</a>`;
  }
  const r = results[a.id];
  if (r.status === 'setup') return offlineCard(a, M.card.notSetTitle, M.card.notSetSub);
  if (r.status === 'error' && !r.summary) return offlineCard(a, M.card.errorTitle, r.error === 'unauthorized' ? M.card.errorBadToken : M.card.errorOther);
  const s = r.summary;
  if (!s) {
    return `<a class="glass app" href="${esc(a.path)}"><span class="app-name" style="--app-c:${esc(a.color)}">${icon}${esc(a.name)}</span>
      <span class="sk" style="height:30px;width:70%;margin-top:14px"></span><span class="sk" style="height:10px;width:85%;margin-top:9px"></span></a>`;
  }
  const [main, ...more] = s.stats || [];
  const title = s.title || a.name;
  const meta = r.status === 'error' ? `<div class="app-meta err mono">OFFLINE · ${esc(ago(r.at))}</div>`
    : r.status === 'loading' ? `<div class="app-meta mono">${esc(r.at ? M.card.updating(ago(r.at)) : M.card.loading)}</div>`
      : `<div class="app-meta mono">${esc(M.card.updated(ago(r.at)))}</div>`;
  return `<a class="glass app" href="${esc(a.path)}">
    <span class="app-name" style="--app-c:${esc(a.color)}">${icon}<span class="nm">${esc(title)}</span></span>
    ${main ? `<div class="app-big">${esc(main.value)}<small> ${esc(main.unit)}</small></div><div class="app-sub">${esc(main.label)}${more[0] ? ` · ${esc(more[0].value)} ${esc(more[0].unit)}` : ''}</div>` : ''}
    ${meta}</a>`;
}

function offlineCard(a, title, sub) {
  return `<a class="glass app offline" href="${esc(a.setupLink || a.path)}">
    <div class="tag mono">● MODULE OFFLINE</div>
    <div class="row"><div><b>${esc(a.name)} · ${esc(title)}</b><small>${esc(sub)}</small></div><span class="pill">${esc(M.card.setupButton)}</span></div></a>`;
}

/* ---------- หน้า welcome (HUD) ---------- */
// บรรทัดบูตติ๊กตามการโหลดจริงของแต่ละแอป: CONNECTING X ··· → X CONNECTED ✓ (หรือ OFFLINE / NOT SET)
// มีข้อมูลที่จำไว้แล้ว = ติ๊ก "X LOADED ✓" ทันทีที่อ่านข้อมูลนั้นได้ (ห่างกันทีละนิด) แล้วซิงก์จริงต่อเบื้องหลัง
// แสดงทุกครั้งที่เปิดแอปใหม่ (cold start) · สลับแอป/กลับจากแอปลูกไม่แสดง · แตะที่ไหนก็ข้าม · ยาวสุด WELCOME_MAX
const syncApps = () => APPS.filter((a) => a.summary);
const upName = (a) => a.name.toUpperCase();
let welcomeTimer = null;
const cacheTick = {}; // แอปที่ติ๊กจากข้อมูลที่จำไว้แล้ว (ระหว่างรอข้อมูลใหม่)
function renderSync() {
  const list = syncApps();
  const log = $('#syncLog');
  if (!log.children.length) {
    log.innerHTML = `<div class="on"><span class="lbl">ALPHA ONLINE</span><span class="st ok">✓</span></div>${list.map((a) => `<div data-app="${esc(a.id)}"><img src="${esc(a.icon)}" alt="" width="16" height="16"><span class="lbl"></span><span class="st"></span></div>`).join('')}`;
    list.forEach((a, i) => setTimeout(() => log.querySelector(`[data-app="${a.id}"]`)?.classList.add('on'), reduceMotion ? 0 : 120 + i * 140));
  }
  let done = 0;
  for (const a of list) {
    const row = log.querySelector(`[data-app="${a.id}"]`);
    const r = results[a.id];
    const [lbl, st, cls] = r.status === 'loading' && cacheTick[a.id] && r.summary ? [`${upName(a)} LOADED`, '✓', 'ok']
      : r.status === 'loading' ? [`CONNECTING ${upName(a)}`, '···', 'wait']
      : r.status === 'ok' ? [`${upName(a)} CONNECTED`, '✓', 'ok']
        : r.status === 'setup' ? [`${upName(a)} NOT SET`, '✕', 'bad']
          : [`${upName(a)} ${r.summary ? 'LAST DATA' : 'OFFLINE'}`, r.summary ? '!' : '✕', r.summary ? 'warn' : 'bad'];
    row.querySelector('.lbl').textContent = lbl;
    const stEl = row.querySelector('.st');
    stEl.textContent = st; stEl.className = `st ${cls}`;
    if (r.status !== 'loading' || (cacheTick[a.id] && r.summary)) done += 1;
  }
  $('#syncBar').style.width = `${Math.round(((1 + done) / (1 + list.length)) * 100)}%`;
  const all = done === list.length;
  $('#syncWelcome').textContent = all ? M.sync.welcome : '';
  $('#syncWelcome').classList.toggle('on', all);
  $('#syncIssues').innerHTML = list.filter((a) => results[a.id].status === 'setup' || (results[a.id].status === 'error' && !results[a.id].summary)).map(appCard).join('');
  // ครบทุกแอปแล้ว: ค้างข้อความต้อนรับครู่หนึ่ง (ไม่เกินเวลาสูงสุด) แล้วเข้าหน้าแรก · มีแอปต้องตั้งค่า = รอให้แตะเอง
  const issues = list.some((a) => results[a.id].status === 'setup' || (results[a.id].status === 'error' && !results[a.id].summary));
  // v4 (#88): หน้า welcome แบบ mock ไม่รอโหลดครบ · ปิดเองตามเวลา (showSync) หรือแตะเพื่อข้าม
  void issues;
}

function showSync() {
  const el = $('#sync');
  if (document.documentElement.classList.contains('welcome')) el.style.animation = 'none'; // ขึ้นอยู่แล้วจาก <head>
  el.hidden = false;
  el.classList.remove('closing');
  $('#syncLog').innerHTML = '';
  $('#syncBot').innerHTML = Char.bot('general', charCfg); // v4: น้อง Alpha เด้งขึ้นกลางจอ
  session.set(WELCOME_SESSION, '1');
  renderSync();
  // มี cache = ติ๊กจากข้อมูลที่จำไว้ทีละบรรทัดเร็วๆ (หน้าแรกแสดงข้อมูลล่าสุดได้เลย) · ไม่มีเลย = รอข้อมูลจริงได้ถึง TIMEOUT
  const hasCache = Object.values(results).some((r) => r.summary);
  if (hasCache) syncApps().forEach((a, i) => setTimeout(() => { cacheTick[a.id] = true; if (!$('#sync').hidden) renderSync(); }, (reduceMotion ? 0 : 250) + i * 150));
  clearTimeout(welcomeTimer);
  welcomeTimer = setTimeout(hideSync, WELCOME_V4);
}
function hideSync() {
  const el = $('#sync');
  if (el.hidden || el.classList.contains('closing')) return;
  clearTimeout(welcomeTimer);
  el.style.animation = '';
  el.classList.add('closing');
  setTimeout(() => { el.hidden = true; el.classList.remove('closing'); }, reduceMotion ? 0 : 400);
}
const needWelcome = () => !session.get(WELCOME_SESSION);

/* ---------- โหลดสรุปจากทุกแอป (ขนาน) ---------- */
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function loadOne(a) {
  const r = results[a.id];
  r.status = 'loading';
  const t0 = performance.now();
  try {
    // #95 ข้อ 7 (7 ธ.ค. 2026): timeout ครอบทั้ง import ด้วย · เน็ตหลุด/ปลายทางไม่ตอบ import ค้างได้ แล้วรายงานค้าง "กำลังอัปเดต…" ตลอด
    const s = await withTimeout(import(a.summary).then((mod) => mod.getSummary()), TIMEOUT);
    logPerf(`summary ${a.name}`, performance.now() - t0);
    if (s?.needsSetup) { r.status = 'setup'; r.summary = null; delete cache[a.id]; }
    else {
      r.status = 'ok'; r.summary = s; r.at = Date.now(); r.error = null;
      cache[a.id] = { summary: s, at: r.at };
    }
    store.set(CACHE_KEY, cache);
  } catch (err) {
    console.error(`[hub] ${a.id}`, err);
    logPerf(`summary ${a.name}${err?.message === 'timeout' ? ' timeout' : ''}`, performance.now() - t0, false);
    r.status = 'error';
    r.error = err?.message || 'failed';
  }
  renderHome();
  if (!$('#sync').hidden) renderSync();
}

async function refresh() {
  if (syncing) return;
  syncing = true;
  const started = performance.now();
  for (const a of APPS) if (a.summary) results[a.id].status = 'loading';
  renderHome();
  if (!$('#sync').hidden) renderSync();
  await Promise.allSettled(APPS.filter((a) => a.summary).map(loadOne));
  syncing = false;
  syncedAt = new Date();
  renderHome();
  // เปิดหน้ารายงานค้างไว้ระหว่างซิงก์ → อัปเดตด้วยข้อมูลใหม่
  if (!$('#report').hidden) renderReport();
  await ready;
  morningBrief();
  logPerf('sync all', performance.now() - started, !Object.values(results).some((r) => r.status === 'error'));
  prefetchApps();
}

/* ---------- หน้ารายงาน ---------- */
let typingTimer = null;
const factsOf = (id) => (results[id]?.status !== 'setup' && results[id]?.summary?.facts) || null;
// แอปที่ส่ง facts มา = hub แต่งประโยคเรื่องของแอปนั้นเองทั้งหมด (แจ้งเตือนของแอปนั้นไม่ต้องอ่านซ้ำ)
const SPEECH_APPS = new Set(['finance-app', 'fuel-logger']);

// สรุปทั้งวัน: ค่ากิน (+วันเงินเดือนเข้า) → ค่างวด → รถ → เรื่องอื่นๆ (แจ้งเตือนจากแอปอื่น) → แอปที่ยังไม่ได้ตั้งค่า
// ใช้ข้อความชุดเดียวกันทั้งบนจอและตอนอ่านออกเสียง
function brief({ tease = null } = {}) {
  const status = (id) => results[id]?.status;
  // แอปที่โหลดไม่สำเร็จรอบนี้: ไม่ใช้ข้อมูลเก่า แล้วบอกว่าส่วนไหนขาด (ไม่แน่ใจ) · โหลดไม่ได้เลยสักแอป = ขอโทษ
  // (โหลดไม่ได้ทุกแอป → สรุปจากข้อมูลล่าสุดที่จำไว้เหมือนเดิม แต่ตัวละครทำหน้าขอโทษ)
  const live = APPS.filter((a) => a.summary && status(a.id) !== 'setup');
  const allFailed = live.length > 0 && live.every((a) => status(a.id) === 'error');
  const failed = allFailed ? {} : { money: status('finance-app') === 'error', car: status('fuel-logger') === 'error' };
  const fin = factsOf('finance-app');
  const fuel = factsOf('fuel-logger');
  const finPath = APPS.find((a) => a.id === 'finance-app')?.path;
  const fuelPath = APPS.find((a) => a.id === 'fuel-logger')?.path;
  const links = {
    food: finPath && `${finPath}#today`, install: finPath && `${finPath}#loans`,
    fuel: fuelPath && `${fuelPath}#add`, care: fuelPath && `${fuelPath}#care`,
  };
  const b = compose({ fin, fuel, settings, links, failed, allFailed });
  const items = b.topics.map((t) => ({ text: t.text, link: t.link, key: t.key }));
  for (const a of allAlerts()) {
    if (SPEECH_APPS.has(a.app.id)) continue;
    items.push({ text: a.text, link: a.items?.length ? null : a.link || a.app.path, group: a.items?.length ? a : null, app: a.app });
  }
  // แซว: ต่อท้ายสรุป ก่อนส่วน "ท้าย"
  if (tease) items.push({ text: tease.text, link: null, key: 'tease' });
  if (items.length && !b.nothing) wrap(items.map((i) => i.text)).forEach((t, i) => { items[i].text = t; });
  return { items, emotion: tease ? 'tease' : b.emotion, fin: failed.money ? null : fin };
}

// จำนวนครั้งที่กดฟังสรุปวันนี้ (ใช้กับแซว "ฟังรอบที่ 3")
const LISTEN_KEY = 'hub.listens';
function bumpListen() {
  const today = new Date().toDateString();
  const v = store.get(LISTEN_KEY, {});
  const count = (v.day === today ? v.count : 0) + 1;
  store.set(LISTEN_KEY, { day: today, count });
  return count;
}
const listenCount = () => { const v = store.get(LISTEN_KEY, {}); return v.day === new Date().toDateString() ? v.count : 0; };

// แซวเลือกครั้งเดียวต่อการเปิดหน้าสรุปหนึ่งครั้ง (เปิดหน้าสรุปใหม่ = เลือกใหม่ แต่ทั้งวันแซวได้ครั้งเดียว)
let reportSession = 0;
let teaseMem = { session: -1, tease: null };
let reteaseNext = false;

let lastLines = [];
function reportLines() {
  if (teaseMem.session !== reportSession || (reteaseNext && !teaseMem.tease)) {
    const base = brief();
    teaseMem = { session: reportSession, tease: pickTease({ emotion: base.emotion, fin: base.fin, listens: listenCount() }) };
  }
  reteaseNext = false;
  const { items, emotion } = brief({ tease: teaseMem.tease });
  setEmotion(emotion);
  const lines = [];
  for (const it of items) {
    const g = it.group;
    lines.push({ html: `&gt; ${esc(it.text)}${g ? ' <span class="go">▾</span>' : ''}`, text: it.text, link: it.link, toggle: !!g, key: it.key, app: it.app || g?.app });
    if (g) for (const sub of g.items) lines.push({ html: `<span class="go">└</span> ${esc(sub.text)}`, link: sub.link || g.link || g.app.path, sub: true });
  }
  for (const a of APPS) {
    const r = results[a.id];
    if (r?.status === 'setup') lines.push({ html: `&gt; <span class="i">${esc(M.report.notSet(a.name))}</span>`, text: M.report.notSet(a.name), link: a.setupLink || a.path, key: 'setup' });
  }
  if (!lines.length) lines.push({ html: `&gt; ${esc(M.report.empty)}`, text: M.report.empty });
  lastLines = lines;
  return lines;
}

// v4 (#88 · 5 ธ.ค. 2026) แบบ mock: หัว "รายงานวันนี้" + การ์ดทีละเรื่อง (ไอคอน · หัวเรื่อง · ข้อความ · เรื่องย่อยในการ์ด) · ไม่พิมพ์ทีละตัวแล้ว
const RP_KIND = {
  food: ['wallet', 'a', 'ค่ากิน'], install: ['wallet', 'b', 'ค่างวด'], fuel: ['gas-pump', 'c', 'รถ'], care: ['gas-pump', 'c', 'รถ'],
  tease: ['comments', 'd', 'Alpha'], setup: ['sliders', 'd', 'ยังไม่ได้ตั้งค่า'],
};
function rpKind(l) {
  if (RP_KIND[l.key]) return RP_KIND[l.key];
  if (l.app) return [l.app.id === 'fuel-logger' ? 'gas-pump' : l.app.id === 'finance-app' ? 'wallet' : 'bolt', 'b', l.app.name];
  return ['clock', 'a', 'สรุป'];
}
const RSVG = (d) => `<svg class="sic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const RIC = {
  food: RSVG('<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 1-3 4-3 7h3v11"/>'),
  card: RSVG('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/>'),
  car: RSVG('<path d="M5 16l1.5-5.2A2 2 0 0 1 8.4 9.3h7.2a2 2 0 0 1 1.9 1.5L19 16"/><rect x="3.5" y="15" width="17" height="4.5" rx="1.5"/>'),
  tasks: RSVG('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>'),
  link: RSVG('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
};
function rpRing(p, size = 64, w = 8) {
  const r = (size - w) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, p || 0));
  return `<svg class="rp4-ring${p > 1 ? ' bad' : ''}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${w}" class="bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${w}" class="fg" stroke-dasharray="${(c * v).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}
function renderReport() {
  const anyError = Object.values(results).some((r) => r.status === 'error');
  const ts = syncedAt || new Date();
  const lines = reportLines(); // ใช้อ่านออกเสียง + คำแซวของ Alpha
  $('.rp-title b', $('#report')).textContent = 'รายงานวันนี้';
  // โหลดไม่สำเร็จ = ออฟไลน์ + เวลาของข้อมูลล่าสุดที่มี (จาก cache) ไม่ใช่เวลาที่ลองโหลด
  const lastAt = Math.max(0, ...Object.values(results).map((r) => r.at || 0));
  const hm = (t) => clock(new Date(t)).slice(0, 5);
  $('#rpState').innerHTML = `<i class="rp4-dot${anyError ? ' bad' : ''}"></i>Alpha · ${syncing ? 'กำลังอัปเดต…'
    : anyError ? `ออฟไลน์ · ${lastAt ? `ข้อมูลเมื่อ ${new Date(lastAt).toDateString() === new Date().toDateString() ? hm(lastAt) : ago(lastAt)}` : 'ยังไม่มีข้อมูล'}`
      : `อัปเดต ${clock(ts).slice(0, 5)}`}`;
  const app = (id) => APPS.find((a) => a.id === id);
  const fin = results['finance-app']?.status !== 'setup' ? results['finance-app']?.summary : null;
  const fuel = results['fuel-logger']?.status !== 'setup' ? results['fuel-logger']?.summary : null;
  const head = (ic, v, name, pill = '') => `<span class="c4-k"><span class="c4-ic" style="background:var(--ic-${v})">${ic}</span>${esc(name)}${pill}</span>`;
  const cards = [];
  if (fin?.facts) {
    const f = fin.facts;
    const p = f.foodBudget ? f.foodActual / f.foodBudget : 0;
    const over = f.over > 0;
    const stat = finStatus(f);
    cards.push(`<a class="card rp4-card" href="${esc(app('finance-app')?.path || '#')}">${head(RIC.food, 'a', 'ค่ากิน', `<span class="c4-pill${stat !== 'good' ? ' bad' : ''}">${stat === 'bad' ? 'เกินงบ' : stat === 'warn' ? 'เร็วกว่าแผน' : 'ตามแผน'}</span>`)}
      <span class="rp4-row"><span class="sp"><small>ค่ากินรอบนี้ / งบ</small><b class="rp4-mid">฿${num(f.foodActual)} <em>/ ฿${num(f.foodBudget)}</em></b></span>${rpRing(p)}</span>
      <small class="rp4-note">${f.daysToPayday === 0 ? 'วันนี้เงินเดือนเข้า' : `${over ? `เกินงบรอบนี้ ฿${num(f.over)}` : `ใช้ได้วันละ ~฿${num(f.perDay)}`} · เงินเดือนเข้าอีก ${f.daysToPayday} วัน`}</small></a>`);
    const pays = (fin.alerts || []).filter((a) => a.kind === 'installment' || a.kind === 'payday');
    if (pays.length) {
      cards.push(`<div class="card rp4-card">${head(RIC.card, 'b', 'ค่างวด')}
        ${pays.map((a) => { const [t1, ...rest] = String(a.text).split(' · '); const m = t1.match(/฿[\d,.]+/);
          return `<a class="rp4-li" href="${esc(a.link || '#')}"><span class="t">${esc((m ? t1.replace(m[0], '') : t1).replace(/^ผ่อน\s+/, '').trim())}<small>${esc(rest.join(' · '))}</small></span><b>${m ? esc(m[0]) : ''}</b></a>`; }).join('')}</div>`);
    }
  }
  if (fuel) {
    const bits = [...(fuel.brief || []), ...(fuel.alerts || []).map((a) => a.text)];
    if (bits.length) cards.push(`<a class="card rp4-card" href="${esc(app('fuel-logger')?.path || '#')}">${head(RIC.car, 'c', 'รถ')}<p class="rp4-p">${bits.map(esc).join(' · ')}</p></a>`);
  }
  const other = [];
  if (tasks && tasks.total != null) other.push(`งานค้าง ${tasks.total} เรื่อง`);
  for (const a of APPS) {
    if (['finance-app', 'fuel-logger'].includes(a.id)) continue;
    const r = results[a.id];
    if (!r?.summary || r.status === 'setup') continue;
    for (const al of r.summary.alerts || []) other.push(al.text);
    for (const b of r.summary.brief || []) other.push(b);
  }
  const tease = lines.find((l) => l.key === 'tease');
  if (tease) other.push(tease.text);
  if (other.length) cards.push(`<div class="card rp4-card">${head(RIC.tasks, 'd', 'เรื่องอื่นจากแอปอื่น')}<p class="rp4-p">${other.map(esc).join(' · ')}</p></div>`);
  const notSet = APPS.filter((a) => results[a.id]?.status === 'setup');
  const failed = APPS.filter((a) => results[a.id]?.status === 'error');
  if (failed.length) cards.push(`<div class="card rp4-card flat">${head(RIC.link, 'd', 'โหลดไม่สำเร็จ')}<small class="rp4-note">${esc(failed.map((a) => a.name).join(' · '))}</small></div>`);
  if (notSet.length) cards.push(`<a class="card rp4-card flat" href="${esc(notSet[0].setupLink || notSet[0].path)}">${head(RIC.link, 'd', 'ยังไม่ได้ตั้งค่า')}<small class="rp4-note">${esc(notSet.map((a) => a.name).join(' · '))}</small></a>`);
  $('#rpBody').innerHTML = cards.join('') || `<p class="rp4-hello">${esc(M.report.empty)}</p>`;
  return lines;
}

// พิมพ์ทีละบรรทัด (ตัดตามตัวอักษรไทยแบบ grapheme เพื่อไม่ให้สระลอย)
function typeLines() {
  clearInterval(typingTimer);
  if (reduceMotion) return;
  const nodes = [...document.querySelectorAll('#rpBody .tx')];
  const seg = 'Segmenter' in Intl ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
  const jobs = nodes.map((n) => {
    const html = n.innerHTML;
    const text = n.textContent;
    n.textContent = '';
    n.parentElement.style.visibility = 'hidden';
    return { n, html, chars: seg ? [...seg.segment(text)].map((s) => s.segment) : [...text] };
  });
  let j = 0, k = 0;
  typingTimer = setInterval(() => {
    const job = jobs[j];
    if (!job) { clearInterval(typingTimer); return; }
    job.n.parentElement.style.visibility = '';
    k += 3;
    if (k >= job.chars.length) { job.n.innerHTML = job.html; j++; k = 0; }
    else job.n.textContent = job.chars.slice(0, k).join('');
  }, 22);
}

function openReport({ push = true } = {}) {
  if (!messagesReady) { ready.then(() => openReport({ push })); return; }
  const el = $('#report');
  if (!el.hidden) return;
  el.hidden = false;
  el.scrollTop = 0;
  reportSession++;
  renderReport();
  reportPushed = push;
  if (push) history.pushState({ report: true }, '', '#report');
}
let reportPushed = false;
function closeReport({ pop = true } = {}) {
  const el = $('#report');
  if (el.hidden) return;
  stopSpeaking();
  clearInterval(typingTimer);
  el.classList.add('closing');
  setTimeout(() => { el.hidden = true; el.classList.remove('closing'); }, reduceMotion ? 0 : 400);
  if (pop && location.hash === '#report') {
    if (reportPushed) history.back();
    else history.replaceState(null, '', location.pathname);
  }
}
window.addEventListener('popstate', () => { if (location.hash !== '#report') closeReport({ pop: false }); });

/* ---------- เสียง ---------- */
const canSpeak = 'speechSynthesis' in window;
// เสียงผู้หญิงภาษาไทย: Kanya (iPhone/Mac), Narisa / Premwadee (Windows), Google ภาษาไทย (Android/Chrome)
const FEMALE_TH = /kanya|narisa|premwadee|google|female|ผู้หญิง/i;
const MALE_TH = /pattara|niwat|male(?!.*female)/i;
function thaiVoice() {
  const th = speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith('th'));
  return th.find((v) => FEMALE_TH.test(v.name)) || th.find((v) => !MALE_TH.test(v.name)) || th[0] || null;
}
if (canSpeak) speechSynthesis.getVoices(); // iPhone โหลดรายชื่อเสียงช้า เรียกไว้ก่อน
// โหมดเสียง: device = เสียงในเครื่อง, siri = ส่งข้อความให้คำสั่งลัดใน iPhone อ่านด้วยเสียง Siri
const VOICE_KEY = 'hub.voice';
let voiceMode = store.get(VOICE_KEY, 'device') === 'siri' ? 'siri' : 'device';

// แปลงข้อความให้อ่านออกเสียงลื่นขึ้น เช่น ฿1,500 → 1,500 บาท, กม./ล. → กิโลเมตรต่อลิตร
function sayable(text) {
  return String(text)
    .replace(/฿\/กม\./g, 'บาทต่อกิโลเมตร')
    .replace(/กม\.\/ล\./g, 'กิโลเมตรต่อลิตร')
    .replace(/กม\./g, 'กิโลเมตร')
    .replace(/฿\s?([\d,.]+)/g, '$1 บาท')
    .replace(/~/g, 'ประมาณ ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/[<>]/g, '');
}

function speakWithShortcut(text) {
  const q = new URLSearchParams({ name: M.voice.shortcutName, input: 'text', text });
  location.href = `shortcuts://run-shortcut?${q.toString().replace(/\+/g, '%20')}`;
}

function speak(raw, onEnd) {
  const text = sayable(raw || '');
  if (!text) return;
  if (voiceMode === 'siri') { speakWithShortcut(text); setTimeout(() => onEnd?.(), 1500); return; }
  if (!canSpeak) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'th-TH';
  const voice = thaiVoice();
  if (voice) u.voice = voice;
  u.rate = 1.02;
  setSpeaking(true);
  u.onend = u.onerror = () => { setSpeaking(false); onEnd?.(); };
  speechSynthesis.speak(u);
}
// ตอนอ่านออกเสียง: ตัวละครในหน้ารายงานเด้งตามจังหวะ
function setSpeaking(on) {
  $('#rpAvatar').classList.toggle('speaking', on);
}
function stopSpeaking() {
  if (canSpeak) speechSynthesis.cancel();
  setSpeaking(false);
  $('#speakBtn').classList.remove('on');
  $('#popListen').classList.remove('on');
}
function renderVoice() {
  $$('#voiceSeg [data-voice]').forEach((b) => {
    b.textContent = M.voice[b.dataset.voice];
    b.setAttribute('aria-checked', String(b.dataset.voice === voiceMode));
  });
  $('#voiceNote').textContent = voiceMode === 'siri' ? M.voice.siriNote(M.voice.shortcutName) : M.voice.deviceNote;
  $('#voiceTest').textContent = M.voice.test;
  $('#speakBtn').hidden = voiceMode === 'device' && !canSpeak;
}
$('#voiceSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-voice]');
  if (!b) return;
  stopSpeaking();
  voiceMode = b.dataset.voice;
  store.set(VOICE_KEY, voiceMode);
  renderVoice();
});
$('#voiceTest').addEventListener('click', () => speak(M.voice.testText));
renderVoice();
let fromBrief = false; // ปุ่มอ่านถูกกดต่อจากชิปสรุป/สรุปตอนเช้า (นับการฟังไปแล้ว)
$('#speakBtn').addEventListener('click', () => {
  const btn = $('#speakBtn');
  if (btn.classList.contains('on')) { stopSpeaking(); return; }
  // กดฟังเองในหน้าสรุป = นับเป็นการฟังอีกรอบ ถ้าถึงรอบที่ 3 และวันนี้ยังไม่ได้แซว → สรุปใหม่ให้มีประโยคแซว
  if (!fromBrief) {
    const n = bumpListen();
    if (!$('#report').hidden && n >= 3 && !teaseUsedToday()) { reteaseNext = true; renderReport(); }
  }
  fromBrief = false;
  btn.classList.add('on');
  // อ่านประโยคชุดเดียวกับที่แสดงอยู่ (ไม่สุ่มใหม่)
  const lines = $('#report').hidden || !lastLines.length ? reportLines() : lastLines;
  const text = lines.filter((l) => !l.sub && l.text).map((l) => l.text).join(' . ');
  speak(text, () => btn.classList.remove('on'));
});

/* ---------- ตำแหน่งการ์ดจด (log-layer) ตอนคีย์บอร์ดขึ้น ---------- */
// ช่องสั่งงานวางจากขอบล่างของพื้นที่ที่วาดได้ (ไม่ใช้ความสูงจอ เพราะ PWA บน iPhone จะตัดส่วนที่เกินทิ้ง)
// ตอนพิมพ์: ชิดเหนือคีย์บอร์ดตามขอบล่างของ visual viewport (--vv-bottom)
// ช่องสั่งงานยึดขอบล่างของส่วนที่มองเห็นจริงเสมอ (CSS: top = --vv-bottom แล้วเลื่อนขึ้นเท่าความสูงตัวเอง)
// คีย์บอร์ดขึ้น: visual viewport สั้นลง → ช่องเลื่อนตามมาติดเหนือคีย์บอร์ดพอดี (อัปเดตทุกเฟรมที่ viewport ขยับ)
const vv = window.visualViewport;
let placeQueued = false;
function placeCmd() {
  placeQueued = false;
  const typing = !!document.activeElement?.closest?.('.lc');
  const vvBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  document.documentElement.style.setProperty('--vv-bottom', `${Math.round(vvBottom)}px`);
  document.body.classList.toggle('kb-open', typing && window.innerHeight - (vv ? vv.height : window.innerHeight) > 80);
}
const queuePlace = () => { if (!placeQueued) { placeQueued = true; requestAnimationFrame(placeCmd); } };
placeCmd();
window.addEventListener('resize', queuePlace);
if (vv) { vv.addEventListener('resize', queuePlace); vv.addEventListener('scroll', queuePlace); }
// iOS เลื่อนทั้งหน้าตอนแตะช่องพิมพ์ (ช่องเด้งไปกลางจอ) → ดึงหน้ากลับที่เดิมทันทีที่มันเลื่อน
window.addEventListener('scroll', () => { if (window.scrollY !== 0) window.scrollTo(0, 0); queuePlace(); }, { passive: true });
let answerTimer = null;
function showAnswer(say, sub) {
  const el = $('#answer');
  el.innerHTML = `${esc(say)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
  el.hidden = false;
  clearTimeout(answerTimer);
  answerTimer = setTimeout(() => { el.hidden = true; }, 6500);
}

// อารมณ์ชั่วคราวระหว่างที่คำตอบขึ้นอยู่ แล้วกลับเป็นอารมณ์ของสรุป
let flashTimer = null;
let flashing = false;
// ms = 0: ค้างไว้จนกว่าจะเรียก flashEmotion ใหม่หรือ endFlash() (เช่นตอนการ์ดเปิดอยู่)
function flashEmotion(e, ms = 6500) {
  flashing = true;
  faces.forEach((f) => f.setEmotion(e));
  clearTimeout(flashTimer);
  if (ms) flashTimer = setTimeout(endFlash, ms);
}
function endFlash() {
  clearTimeout(flashTimer);
  flashing = false;
  faces.forEach((f) => f.setEmotion(curEmotion || 'greet'));
}
// ตอบสั้นๆ: ประโยคจาก messages/th.json + อารมณ์ (+ อ่านออกเสียงถ้าสั่งด้วยเสียง)
const spaced = (vars = {}) => Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, k === 'item' && /^[A-Za-z0-9]/.test(String(v)) ? ` ${v}` : v]));
const line = (key, vars) => (renderLine(key, spaced(vars), { daily: false }) || '').replace(/\s+/g, ' ').trim();
function reply(parts, emotion, voice = false) {
  const text = (Array.isArray(parts) ? parts : [parts]).map(([key, vars]) => line(key, vars)).filter(Boolean).join(' ');
  if (!text) return '';
  showAnswer(text);
  flashEmotion(emotion);
  if (voice) speak(text);
  return text;
}

/* ---------- จดรายรับรายจ่าย (log/*) ---------- */
const LEARNED_KEY = 'alpha.learnedCategory';
const learned = () => store.get(LEARNED_KEY, {});
const fmtMoney = (n) => Math.round(Number(n) || 0);
// รอบเงินเดือน (กติกาเดียวกับ calc.js: วันที่ 25 ขึ้นไป = รอบเดือนนี้) ใช้บอกว่าจดลงรอบที่แล้วหรือเปล่า
const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const cycleStart = (d) => (d.getDate() >= 25 ? new Date(d.getFullYear(), d.getMonth(), 1) : new Date(d.getFullYear(), d.getMonth() - 1, 1));
const cycleLabel = (d) => { const m = cycleStart(d).getMonth(); return `รอบ 26 ${TH_M[m]}–24 ${TH_M[(m + 1) % 12]}`; };
const isPrevCycle = (d) => cycleStart(d) < cycleStart(new Date());
const LOG_EMOTION = { A: 'ok', B: 'advise', F: 'worry', C: 'no', D: 'no', E: 'sulk' };

function confirmSay(st) {
  const rows = st.rows;
  const total = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const missing = st.type !== 'รายรับ' && rows.find((r) => !r.category);
  if (missing) return [[['log-confirm-ask-category', { item: missing.item || 'รายการนี้' }]], 'advise'];
  if (st.lateNight && st.dateGuess) return [[['log-confirm-late-night']], 'unsure'];
  if (rows.some((r) => r.guess)) return [[['log-confirm-guess']], 'unsure'];
  const big = rows.find((r) => isBig(r));
  if (big) return [[['log-confirm-big', { amount: big.amount }]], 'interrupt'];
  if (st.type === 'รายรับ') return [[['log-confirm-income', { amount: rows[0].amount, item: rows[0].item }]], 'ok'];
  if (rows.length > 1) return [[['log-confirm-multi', { count: rows.length, total }]], 'work'];
  return [[['log-confirm-one', { item: rows[0].item, amount: rows[0].amount, category: rows[0].category }]], 'work'];
}

function openLog(parsed, raw, voice) {
  if (parsed.dateError) { reply([[parsed.dateError === 'future' ? 'log-date-future' : 'log-date-old']], 'unsure', voice); return; }
  const type = parsed.entries[0].type;
  const rows = parsed.entries.map((e) => {
    if (type === 'รายรับ') return { item: e.item, amount: e.amount, category: null, guess: false };
    const c = categorize(e.item, { table: CATEGORY_TABLE, learned: learned() });
    return { item: e.item, amount: e.amount, category: c.category, guess: c.guess };
  });
  const st = { rows, type, date: parsed.date, dateGuess: parsed.dateGuess, lateNight: parsed.lateNight };
  const [parts, emotion] = confirmSay(st);
  const say = parts.map(([k, v]) => line(k, v)).filter(Boolean).join(' ');
  openCard({
    ...st, note: parsed.note, raw: voice ? raw : null, say,
    cycleText: isPrevCycle(parsed.date) ? cycleLabel(parsed.date) : '',
    onChange: (cs) => { cs.cycleText = isPrevCycle(cs.date) ? cycleLabel(cs.date) : ''; },
    onSave: saveLog, onCancel: () => cancelLog(false),
  });
  flashEmotion(emotion, 0);
  if (voice && say) speak(say);
}

function cancelLog(voice) {
  closeCard();
  reply([['log-cancelled']], 'greet', voice);
}

async function saveLog(st) {
  // จำหมวดที่บอสเลือกเอง (คำแรกของรายการ → หมวด)
  const mem = learned();
  for (const r of st.rows) if (r.picked && st.type !== 'รายรับ' && learnKey(r.item)) mem[learnKey(r.item)] = r.category;
  store.set(LEARNED_KEY, mem);

  const entries = st.rows.map((r) => ({
    date: iso(st.date), type: st.type, category: st.type === 'รายรับ' ? '' : r.category,
    item: String(r.item).trim(), amount: Number(r.amount), note: String(st.note || '').trim(),
  }));
  setBusy(true);
  flashEmotion('work', 0);
  const res = await sheet.addBatch(entries);
  renderPending();
  if (res.status === 'auth' || res.status === 'config') { setBusy(false); reply([['log-auth-failed']], 'sorry'); return; }
  if (res.status === 'failed') { setBusy(false); reply([['log-failed']], 'sorry'); return; }
  closeCard();
  if (res.status === 'queued') { reply([['log-queued', { pending: sheet.pendingCount() }]], 'sorry'); return; }

  // จดสำเร็จ: หมวดกิน → พูดยอดค่ากินที่เหลือ (ดึงสรุปของ Finance ใหม่ ใช้สูตรเดียวกับหน้าสรุป)
  const total = entries.reduce((a, e) => a + e.amount, 0);
  const many = entries.length > 1;
  const hasFood = entries.some((e) => e.type === 'รายจ่าย' && e.category === 'กิน');
  let parts = [];
  let emotion = 'ok';
  if (isPrevCycle(st.date)) {
    parts = [['log-saved-prev-cycle', { cycleText: res.data?.cycleText || cycleLabel(st.date).replace(/^รอบ /, '') }]];
    emotion = 'advise';
  } else if (st.type === 'รายรับ') {
    parts = [['log-saved-income', { amount: total }]];
  } else {
    const finApp = APPS.find((a) => a.id === 'finance-app');
    if (hasFood && finApp) await loadOne(finApp);
    const f = hasFood ? factsOf('finance-app') : null;
    const level = f && results['finance-app']?.status === 'ok' ? foodLevel(f, settings) : null;
    const nums = level && { left: fmtMoney(f.left), perDay: fmtMoney(f.perDay), daysLeft: f.daysToPayday, over: fmtMoney(f.over) };
    if (many) parts.push(['log-saved-multi', { count: entries.length, total }]);
    else if (nums) parts.push([f.over > 0 ? 'log-saved-food-over' : 'log-saved-food', nums]);
    else parts.push(['log-saved-other', { item: entries[0].item, amount: entries[0].amount, category: entries[0].category }]);
    if (nums) { parts.push([`log-saved-food-${level}`, nums]); emotion = LOG_EMOTION[level]; }
  }
  reply(parts, emotion);
  showUndoBar(res.batch);
}

// แถบ "เลิกทำ" 10 วินาทีหลังจด (กดแล้วลบทันที)
let undoTimer = null;
function showUndoBar(batch) {
  const n = batch.entries.length;
  $('#logUndoText').textContent = n > 1 ? `จด ${n} รายการแล้ว` : `จด${batch.entries[0].item} ${batch.entries[0].amount.toLocaleString('th-TH')} ฿ แล้ว`;
  $('#logUndo').hidden = false;
  $('#logUndoBtn').onclick = () => { $('#logUndo').hidden = true; doUndo(batch.batchId); };
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => { $('#logUndo').hidden = true; }, 10000);
}

function askUndo(voice) {
  const b = sheet.history()[0];
  if (!b) { reply([['log-undo-none']], 'unsure', voice); return; }
  const e = b.entries[0];
  const [y, m, d] = e.date.split('-').map(Number);
  const when = new Date(y, m - 1, d);
  // log-undo-confirm มี 2 แบบ: ระบุรายการ (ชุดเดียว) / ระบุจำนวน (หลายรายการ) · ส่งเฉพาะตัวแปรที่ตรงกับชุด แบบที่ขาดตัวแปรจะถูกข้าม
  const vars = b.entries.length > 1 ? { count: b.entries.length } : { item: e.item, amount: e.amount, dateText: dateLabel(when) };
  let say = '';
  for (let i = 0; i < 6 && !say; i += 1) say = line('log-undo-confirm', vars);
  openAsk({
    say, lines: b.entries.map((x) => `${x.item} ${x.amount.toLocaleString('th-TH')} ฿`),
    onYes: () => doUndo(b.batchId), onNo: () => { closeCard(); endFlash(); },
  });
  flashEmotion('advise', 0);
  if (voice && say) speak(say);
}
const dateLabel = (d) => {
  const back = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return back === 0 ? 'วันนี้' : back === 1 ? 'เมื่อวาน' : `วันที่ ${d.getDate()} ${TH_M[d.getMonth()]}`;
};

async function doUndo(batchId) {
  const b = sheet.history().find((x) => x.batchId === batchId);
  const r = await sheet.undoBatch(batchId);
  closeCard();
  if (r.ok) {
    // ลบภายใน 2 นาทีหลังจด = แซว · นานกว่านั้น = โอเค
    const quick = b && Date.now() - b.at < 120000;
    reply([[quick ? 'log-undo-done' : 'log-undo-done-late']], quick ? 'tease' : 'ok');
    const finApp = APPS.find((a) => a.id === 'finance-app');
    if (finApp) loadOne(finApp);
    return;
  }
  if (r.error === 'not-last' || r.error === 'changed') reply([['log-undo-blocked']], 'sorry');
  else if (r.error === 'not-found' || r.error === 'none') reply([['log-undo-none']], 'unsure');
  else if (r.error === 'auth' || r.error === 'config') reply([['log-auth-failed']], 'sorry');
  else reply([['log-failed']], 'sorry');
}

// รายการรอส่ง (เน็ตหลุดตอนจด)
function renderPending() {
  const n = sheet.pendingCount();
  const el = $('#logPending');
  el.hidden = !n;
  el.textContent = `รอส่ง ${n} รายการ ›`;
  if (!$('#logQueue').hidden) renderQueue();
}
function renderQueue() {
  const q = sheet.queue();
  $('#logQueueList').innerHTML = q.length ? q.map((b) => `<div class="glass conn" data-batch="${esc(b.batchId)}">
      ${b.entries.map((e) => `<div class="lq-line"><span>${esc(e.item)} · ${esc(e.category || e.type)}</span><b>${esc(e.amount.toLocaleString('th-TH'))} ฿</b></div>`).join('')}
      <div class="conn-actions"><button type="button" class="danger" data-q="drop">ลบ</button><button type="button" class="primary" data-q="send">ส่งตอนนี้</button></div>
    </div>`).join('') : '<p class="set-hint">ไม่มีรายการรอส่งแล้วค่ะ</p>';
}
$('#logPending').addEventListener('click', () => { renderQueue(); $('#logQueue').hidden = false; });
$('#logQueueBack').addEventListener('click', () => { $('#logQueue').hidden = true; });
$('#logQueueList').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-q]');
  if (!b) return;
  const id = b.closest('[data-batch]').dataset.batch;
  if (b.dataset.q === 'drop') { if (confirm('ลบรายการนี้ออกจากคิว? (ยังไม่ได้จดลงชีต)')) sheet.dropQueued(id); }
  else {
    b.disabled = true;
    const r = await sheet.sendQueued(id);
    if (r.ok) reply([['log-queue-sent', { count: 1 }]], 'ok');
    else reply([[r.error === 'auth' || r.error === 'config' ? 'log-auth-failed' : 'log-failed']], 'sorry');
  }
  renderPending();
});
async function flushLogQueue() {
  if (!sheet.pendingCount()) return;
  const r = await sheet.flushQueue();
  renderPending();
  if (r.sent) reply([['log-queue-sent', { count: r.sent }]], 'ok');
  else if (sheet.staleQueued().length) reply([['log-queue-failed', { pending: sheet.pendingCount() }]], 'worry');
}
window.addEventListener('online', flushLogQueue);
bindCard();

/* ---------- events ---------- */
// แตะการ์ดสรุปประจำวัน = popup ข้อความเต็ม (พื้นหลังเบลอ ตัวละครด้านบน)
function openBrief() {
  const lines = briefLines();
  if (!lines.length) return;
  $('#popBot').innerHTML = Char.bot('general', charCfg, 'float');
  $('#popTitle').textContent = lines[0];
  $('#popBody').innerHTML = lines.slice(1).map((l) => `<p>${esc(l)}</p>`).join('');
  $('#popListen').hidden = voiceMode === 'device' && !canSpeak;
  $('#briefPop').hidden = false;
  $('#popClose').focus({ preventScroll: true });
}
function closeBrief() { stopSpeaking(); $('#briefPop').hidden = true; }
$('#brief').addEventListener('click', openBrief);
$('#popClose').addEventListener('click', closeBrief);
$('#briefPop').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeBrief(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#briefPop').hidden) closeBrief(); });
// ฟังสรุป: อ่านประโยคชุดเดียวกับหน้ารายงาน (นับเป็นการฟัง 1 ครั้ง)
$('#popListen').addEventListener('click', () => {
  const b = $('#popListen');
  if (b.classList.contains('on')) { stopSpeaking(); return; }
  bumpListen();
  b.classList.add('on');
  speak(briefLines().join(' . '), () => b.classList.remove('on'));
});
// สลับสว่าง/มืดจากหน้าแรก (อัตโนมัติ → สว่าง/มืด ตรงข้ามกับตอนนี้) · ตั้งละเอียดได้ที่หน้าตั้งค่า
function renderModeBtn() { $('#modeBtn').innerHTML = sic(T.isDark() ? 'sun' : 'moon'); }
$('#modeBtn').addEventListener('click', () => { T.setMode(T.isDark() ? 'light' : 'dark'); renderModeBtn(); });
$('#reportBack').addEventListener('click', () => closeReport());
// แตะตรงไหนก็ได้บนหน้า welcome = ข้าม (ยกเว้นการ์ดตั้งค่าของแอปที่ยังไม่เชื่อม)
$('#sync').addEventListener('click', (e) => { if (!e.target.closest('#syncIssues a')) hideSync(); });
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-report]')) openReport();
  // กาง/หุบรายการย่อยของแจ้งเตือนที่รวมหลายงวด
  const pt = e.target.closest('[data-prep-toggle]');
  if (pt) {
    const open = pt.getAttribute('aria-expanded') !== 'true';
    pt.setAttribute('aria-expanded', String(open));
    pt.nextElementSibling.hidden = !open;
    return;
  }
  const t = e.target.closest('[data-toggle]');
  if (t) {
    const sub = t.nextElementSibling;
    const open = sub.hidden;
    sub.hidden = !open;
    t.setAttribute('aria-expanded', String(open));
  }
  const ts = e.target.closest('[data-toggle-sub]');
  if (ts) {
    const open = ts.getAttribute('aria-expanded') !== 'true';
    ts.setAttribute('aria-expanded', String(open));
    for (let n = ts.nextElementSibling; n && n.classList.contains('rp-sub'); n = n.nextElementSibling) n.hidden = !open;
  }
});

/* ---------- หน้าตั้งค่า (ที่เดียวของ Alpha) ---------- */
const T = globalThis.AlphaTheme;
// รูปแบบ Setup code เดียวกับในแอป: ลิงก์ Apps Script + ?k=TOKEN
function parseSetup(text) {
  let u;
  try { u = new URL(String(text).trim()); } catch { return null; }
  const k = u.searchParams.get('k');
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(u.href) || !k) return null;
  return { url: `${u.origin}${u.pathname}`, k };
}
const editing = new Set(); // แอปที่กำลังแก้ Setup code
const connMsg = {};        // ข้อความสถานะการเชื่อมต่อของแต่ละแอป

function renderSettings() {
  const S = M.settings;
  $('#setTitle').textContent = S.title;
  $('#themeLabel').textContent = S.themeLabel;
  $('#modeLabel').textContent = S.modeLabel;
  $('#langLabel').textContent = S.langLabel;
  $('#connLabel').textContent = S.connLabel;
  $('#alertLabel').textContent = S.alertLabel;
  $('#voiceLabel').textContent = S.voiceLabel;
  // เวลาโหลดล่าสุดของแต่ละอย่าง (ดูความเร็วจริงบน iPhone)
  const lastOf = new Map();
  for (const p of perf) lastOf.set(p.tag, p);
  const perfText = [...lastOf.values()].filter((p) => !/POST/.test(p.tag)).map((p) => `${p.tag} ${(p.ms / 1000).toFixed(1)}s${p.ok ? '' : '✕'}`).join(' · ');
  $('#setFoot').textContent = perfText ? `${S.foot}\nโหลดล่าสุด: ${perfText}` : S.foot;

  const cur = T.choice();
  const tile = (id, t, label) => `<button type="button" role="radio" data-theme-id="${id}" aria-checked="${id === cur}">
    <i style="background:radial-gradient(60% 80% at 25% 20%, ${t.g1}, transparent), radial-gradient(60% 80% at 85% 70%, ${t.g2}, transparent), ${t.bg}; box-shadow: inset 0 0 0 1px ${t.vi}55"></i>${esc(label)}</button>`;
  const tt = T.THEMES;
  $('#themes').innerHTML = Object.entries(tt).map(([id, t]) => tile(id, t, t.name)).join('')
    + `<button type="button" role="radio" data-theme-id="time" aria-checked="${cur === 'time'}"><i style="background:linear-gradient(90deg, ${tt.ocean.bg} 0 33%, ${tt.sunset.bg} 33% 66%, ${tt.aurora.bg} 66%), linear-gradient(90deg, ${tt.ocean.vi}, ${tt.sunset.vi}, ${tt.aurora.vi}); background-blend-mode: screen"></i>${esc(S.themeTime)}</button>`;

  $$('#modeSeg [data-mode]').forEach((b) => { b.textContent = S.modes[b.dataset.mode]; b.setAttribute('aria-checked', String(b.dataset.mode === T.mode())); });
  const lang = T.lang() || 'th';
  $$('#langSeg [data-lang]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.lang === lang)));

  $('#conns').innerHTML = APPS.filter((a) => a.setupKey).map((a) => {
    const setup = store.get(a.setupKey, null);
    const edit = editing.has(a.id) || !setup;
    const msg = connMsg[a.id];
    return `<div class="glass conn" data-conn="${a.id}">
      <div class="conn-head"><img src="${esc(a.icon)}" alt=""><b>${esc(a.name)}</b><span class="conn-state ${setup ? 'on' : 'off'}">${esc(setup ? S.connOn : S.connOff)}</span></div>
      ${edit ? `<textarea rows="3" placeholder="${esc(S.connPlaceholder)}" autocomplete="off" autocapitalize="off" spellcheck="false">${setup && editing.has(a.id) ? esc(`${setup.url}?k=${setup.k}`) : ''}</textarea>
        <div class="conn-actions">${setup ? `<button type="button" data-conn-cancel>${esc(S.connCancel)}</button>` : ''}<button type="button" class="primary" data-conn-save>${esc(S.connSave)}</button></div>`
        : `<div class="conn-actions"><button type="button" data-conn-edit>${esc(S.connEdit)}</button><button type="button" class="danger" data-conn-clear>${esc(S.connClear)}</button></div>`}
      ${msg ? `<p class="conn-msg${msg.err ? ' err' : ''}">${esc(msg.text)}</p>` : ''}
    </div>`;
  }).join('');

  $('#paceLabel').textContent = S.paceLabel;
  $('#paceHint').textContent = S.paceHint;
  $('#paceMin').value = settings.paceMin;
  $('#speechLabel').textContent = S.speechLabel;
  $('#tightLabel').textContent = S.tightLabel;
  $('#overMidLabel').textContent = S.overMidLabel;
  $('#overHighLabel').textContent = S.overHighLabel;
  $('#speechHint').textContent = S.speechHint;
  for (const k of ['tightPerDay', 'overMid', 'overHigh']) $(`#${k}`).value = settings[k];
  renderStudio();
  renderColors();
  renderChatConn();
  $('#briefLabel').textContent = S.briefLabel;
  $('#briefHint').textContent = S.briefHint;
  $('#briefSwitch').setAttribute('aria-checked', String(!!settings.morningBrief));
  renderVoice();
}
// ---------- ตั้งค่าแบบหมวด (v4 · #88 · 5 ธ.ค. 2026): หน้าแรก = รายการหมวด แตะแล้วเข้าหน้าย่อย (.set-page ใน index.html) ----------
const ROOM_NAME = { general: 'Alpha', money: 'Penny', projects: 'Iris' };
const modeName = () => { let m = 'auto'; try { m = JSON.parse(localStorage.getItem('alpha.mode') || '"auto"') || 'auto'; } catch { /* ignore */ } return { auto: 'อัตโนมัติ', light: 'สว่าง', dark: 'มืด' }[m] || 'อัตโนมัติ'; };
const SET_CATS = [
  ['ทั่วไป', [
    ['look', 'sun', 'a', 'หน้าตาและธีม', () => { const c = AC?.get(); const p = AC?.PRESETS.find((x) => x[0] === c?.id); return `${p ? p[1] : 'Custom'} · ${modeName()}`; }],
    ['icon', 'app', 'b', 'App icon', () => { const i = AC?.icons() || {}; return `Hub ${i.hub || 'face'} · Chat ${i.chat || 'face'}`; }],
    ['lang', 'globe', 'c', 'ภาษา', () => (document.documentElement.lang === 'en' ? 'English' : 'ไทย')],
  ]],
  ['ผู้ช่วย', [
    ['char', 'contrast', 'd', 'ตัวละคร', () => Object.keys(ROOM_NAME).map((r) => `${ROOM_NAME[r]} ${(Char.SHAPES[charCfg[r]?.s] || [''])[0]}`).join(' · ')],
    ['voice', 'speaker', 'a', 'เสียงอ่าน', () => 'อ่านข้อความ · พูดเตือนตอนใช้เงิน'],
    ['notify', 'clock', 'b', 'แจ้งเตือน', () => 'เตือนใช้เงิน · สรุปประจำวัน'],
  ]],
  ['ระบบ', [
    ['conn', 'bolt', 'c', 'การเชื่อมต่อ', () => 'Finance · Fuel · แชตบน PC'],
    ['dev', 'filter', 'd', 'สำหรับ dev', () => 'Mockup'],
  ]],
];
const SET_NAME = Object.fromEntries(SET_CATS.flatMap(([, ks]) => ks.map((k) => [k[0], k[3]])));
let setCat = null;
function renderSetMenu() {
  $('#setMenu').innerHTML = SET_CATS.map(([g, ks]) => `<div class="set-label">${esc(g)}</div><div class="set-card set-list">${ks.map(([k, ic, v, name, sub]) =>
    `<button type="button" class="set-li" data-cat="${k}"><span class="c4-ic" style="background:var(--ic-${v})">${SIC[ic] ? sic(ic) : icon(ic)}</span><span class="t"><b>${esc(name)}</b><small>${esc(sub())}</small></span>${icon('chevron-right', 'chev')}</button>`).join('')}</div>`).join('');
}
function setPage(k) {
  setCat = k || null;
  $('#setMenu').hidden = !!setCat;
  $$('#settings .set-page').forEach((p) => { p.hidden = p.dataset.page !== setCat; });
  $('#setTitle').textContent = setCat ? SET_NAME[setCat] : M.settings.title;
  $('#settings').scrollTop = 0;
  if (!setCat) renderSetMenu();
}
$('#setMenu').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (b) setPage(b.dataset.cat); });

function openSettings() {
  renderSettings();
  setPage(null);
  const el = $('#settings');
  el.hidden = false;
  el.scrollTop = 0;
}
function closeSettings() {
  if (location.hash === '#settings') history.replaceState(null, '', location.pathname);
  const el = $('#settings');
  el.classList.add('closing');
  setTimeout(() => { el.hidden = true; el.classList.remove('closing'); }, reduceMotion ? 0 : 400);
}
$('#settingsBtn').addEventListener('click', openSettings);
$('#themes').addEventListener('click', (e) => {
  const b = e.target.closest('[data-theme-id]');
  if (!b) return;
  T.set(b.dataset.themeId);
  renderSettings();
});
$('#modeSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (!b) return;
  T.setMode(b.dataset.mode);
  renderSettings();
  renderModeBtn();
});
$('#langSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lang]');
  if (!b) return;
  T.setLang(b.dataset.lang);
  renderSettings();
});
$('#briefSwitch').addEventListener('click', () => {
  settings.morningBrief = !settings.morningBrief;
  saveSettings();
  renderSettings();
});
// การเชื่อมต่อ Google Sheet ของแต่ละแอป (เขียนลง key เดิมของแอป เช่น fl.setup / fa.setup)
$('#conns').addEventListener('click', async (e) => {
  const card = e.target.closest('[data-conn]');
  if (!card) return;
  const a = APPS.find((x) => x.id === card.dataset.conn);
  const S = M.settings;
  if (e.target.closest('[data-conn-edit]')) { editing.add(a.id); delete connMsg[a.id]; renderSettings(); return; }
  if (e.target.closest('[data-conn-cancel]')) { editing.delete(a.id); delete connMsg[a.id]; renderSettings(); return; }
  if (e.target.closest('[data-conn-clear]')) {
    if (!confirm(S.connConfirmClear(a.name))) return;
    try { localStorage.removeItem(a.setupKey); } catch { /* ignore */ }
    delete cache[a.id]; store.set(CACHE_KEY, cache);
    results[a.id] = { status: 'setup', summary: null, at: null, error: null };
    delete connMsg[a.id];
    renderSettings(); renderHome();
    return;
  }
  if (e.target.closest('[data-conn-save]')) {
    const setup = parseSetup(card.querySelector('textarea').value);
    if (!setup) { connMsg[a.id] = { text: S.connBad, err: true }; renderSettings(); return; }
    store.set(a.setupKey, setup);
    editing.delete(a.id);
    connMsg[a.id] = { text: S.connTesting };
    renderSettings();
    await loadOne(a);
    const r = results[a.id];
    connMsg[a.id] = r.status === 'ok' ? { text: S.connDone } : { text: S.connFail(r.error || 'error'), err: true };
    renderSettings();
  }
});
// เปิดหน้าตั้งค่าจากลิงก์ เช่น /#settings (การ์ดที่ยังไม่เชื่อม หรือปุ่มในแอป)
window.addEventListener('hashchange', () => { if (location.hash === '#settings') openSettings(); });
$('#settingsBack').addEventListener('click', () => (setCat ? setPage(null) : closeSettings()));
$('#paceMin').addEventListener('change', (e) => {
  const v = Math.max(0, Math.round(Number(e.target.value) || 0));
  settings.paceMin = v;
  e.target.value = v;
  saveSettings();
  renderHome();
});
/* ---------- ที่อยู่หน้าแชตบน PC (Tailscale) · key "chat.url" ใช้ร่วมกับหน้า /chat/ ---------- */
// ใช้ทั้งเปิดหน้าแชต และเรียก /api/usage, /api/character บน PC
const CHAT_KEY = 'chat.url';
const chatUrlNow = () => { try { return localStorage.getItem(CHAT_KEY) || ''; } catch { return ''; } };
let chatMsg = null;
function renderChatConn() {
  const v = chatUrlNow();
  if (document.activeElement !== $('#chatUrl')) $('#chatUrl').value = v;
  const st = $('#chatState');
  st.className = `conn-state ${v && chatOnline ? 'on' : 'off'}`;
  st.textContent = !v ? 'ยังไม่ได้ตั้ง' : chatOnline ? 'ออนไลน์' : 'ออฟไลน์';
  $('#chatHint').textContent = chatMsg || 'ดูจาก Tailscale บน PC · ต้องเป็น https และลงท้ายด้วย /app/ · เก็บไว้ในเครื่องนี้เท่านั้น';
  $('#chatHint').style.color = chatMsg && /ต้อง/.test(chatMsg) ? 'var(--rd)' : '';
}
$('#chatUrl').addEventListener('change', async (e) => {
  let v = e.target.value.trim();
  if (v && !/^https:\/\//.test(v)) { chatMsg = 'ต้องขึ้นต้นด้วย https:// ค่ะ'; renderChatConn(); return; }
  if (v && !v.endsWith('/')) v += '/';
  try { if (v) localStorage.setItem(CHAT_KEY, v); else localStorage.removeItem(CHAT_KEY); } catch { /* ignore */ }
  chatMsg = v ? 'กำลังลองเชื่อมต่อ…' : null;
  renderChatConn();
  await loadUsage();
  loadTasks();
  chatMsg = v ? (chatOnline ? 'เชื่อมต่อได้แล้วค่ะ' : 'บันทึกแล้ว แต่ยังต่อ PC ไม่ได้ (PC ปิด หรือเครื่องนี้ไม่ได้ต่อ Tailscale)') : null;
  renderChatConn();
});

/* ---------- ตั้งค่าตัวละคร (สี · ดวงตา · ลอย · กะพริบ) แยกต่อห้องแชต ---------- */
// เก็บบนเครื่อง (alpha.character) + ส่งขึ้น PC (repo alpha → data/character.json) ให้หน้าแชตใช้ค่าเดียวกัน
let studioRoom = 'general';
let charPushMsg = '';
function renderStudio() {
  const c = charCfg[studioRoom];
  $('#charRoom').innerHTML = Char.ROOMS.map((r) => `<button type="button" role="radio" data-room="${r.id}" aria-checked="${r.id === studioRoom}">${esc(r.name)}</button>`).join('');
  $('#charStage').innerHTML = Char.bot(studioRoom, charCfg, 'float');
  $('#charEyes').innerHTML = Object.entries(Char.SHAPES).map(([id, [name]]) => `<button type="button" role="radio" data-s="${id}" aria-checked="${id === c.s}">${Char.bot(studioRoom, charCfg, 'pick', { shape: id }).replace('<span class="bot', '<span data-keep class="bot')}${esc(name)}</button>`).join('');
  $('#charColors').innerHTML = Char.COLORS.map((col) => `<button type="button" class="swatch" role="radio" data-c="${col}" aria-checked="${col === c.c}" aria-label="สี ${col}" style="background:${col}"></button>`).join('');
  $('#floatSwitch').setAttribute('aria-checked', String(charCfg.float));
  $('#blinkSwitch').setAttribute('aria-checked', String(charCfg.blink));
  $('#charHint').textContent = charPushMsg || 'ตัวละครในหน้าแชตเปลี่ยนตามด้วย (บันทึกขึ้น PC ตอนที่ PC เปิดอยู่)';
}
async function setChar(change) {
  charCfg = Char.save(change(structuredClone(charCfg)));
  Char.refreshAll(charCfg);
  globalThis.AlphaColors?.applyIcon();
  renderStudio();
  if (!$('#settings').hidden) renderColors();
  renderHome();
  const ok = await Char.pushToPc(charCfg);
  charPushMsg = ok ? 'บันทึกขึ้น PC แล้วค่ะ หน้าแชตเปลี่ยนตามแล้ว' : 'บันทึกบนเครื่องนี้แล้วค่ะ (PC ปิดอยู่ จะส่งขึ้นตอน PC เปิด)';
  if (!$('#settings').hidden) renderStudio();
}
$('#charRoom').addEventListener('click', (e) => { const b = e.target.closest('[data-room]'); if (b) { studioRoom = b.dataset.room; renderStudio(); } });
$('#charColors').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) setChar((c) => { c[studioRoom].c = b.dataset.c; return c; }); });
$('#charEyes').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) setChar((c) => { c[studioRoom].s = b.dataset.s; return c; }); });

// ---------- สีของแอป (Primary/Secondary · 10 ชุด) + ไอคอนแอป (v4 · #88 · 5 ธ.ค. 2026) → alpha-colors.js ----------
const AC = globalThis.AlphaColors;
function renderColors() {
  if (!AC) return;
  const c = AC.get();
  $('#presets').innerHTML = AC.PRESETS.map(([id, name, p, s2]) => `<button type="button" role="radio" class="preset" data-preset="${id}" aria-checked="${c.id === id}"><span class="sw2"><i style="background:${p}"></i><i style="background:${s2}"></i></span>${esc(name)}</button>`).join('');
  $('#colorP').value = c.p; $('#colorS').value = c.s;
  $('#dotP').style.background = c.p; $('#dotS').style.background = c.s;
  const ic = AC.icons();
  const grid = (set, ids) => ids.map((id) => `<button type="button" role="radio" data-icon="${id}" aria-checked="${ic[set] === id}"><img src="${AC.iconPath(set, id)}" alt="" width="54" height="54">${id[0].toUpperCase() + id.slice(1)}</button>`).join('');
  $('#iconHub').innerHTML = grid('hub', AC.HUB_ICONS);
  $('#iconChat').innerHTML = grid('chat', AC.CHAT_ICONS);
}
$('#presets')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-preset]'); if (!b) return;
  const x = AC.PRESETS.find((p) => p[0] === b.dataset.preset);
  AC.set({ id: x[0], p: x[2], s: x[3] }); renderColors();
});
for (const [id, k] of [['colorP', 'p'], ['colorS', 's']]) {
  $(`#${id}`)?.addEventListener('input', (e) => { const c = { ...AC.get(), id: 'custom' }; c[k] = e.target.value; AC.set(c); $(k === 'p' ? '#dotP' : '#dotS').style.background = e.target.value; });
  $(`#${id}`)?.addEventListener('change', renderColors);
}
for (const [id, set] of [['iconHub', 'hub'], ['iconChat', 'chat']]) {
  $(`#${id}`)?.addEventListener('click', (e) => { const b = e.target.closest('[data-icon]'); if (!b) return; AC.setIcons({ ...AC.icons(), [set]: b.dataset.icon }); renderColors(); });
}
$('#floatSwitch').addEventListener('click', () => setChar((c) => { c.float = !c.float; return c; }));
$('#blinkSwitch').addEventListener('click', () => setChar((c) => { c.blink = !c.blink; return c; }));
for (const k of ['tightPerDay', 'overMid', 'overHigh']) {
  $(`#${k}`).addEventListener('change', (e) => {
    const v = Math.max(0, Math.round(Number(e.target.value) || 0));
    settings[k] = v;
    e.target.value = v;
    saveSettings();
  });
}
// กลับมาที่ Hub (เช่นกดกลับจากแอป หรือสลับแอป) แล้วข้อมูลเก่ากว่า 2 นาที ให้ดึงใหม่เงียบ ๆ
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (!syncedAt || Date.now() - syncedAt > 120000)) { refresh(); loadUsage(); loadTasks(); }
});
window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });

/* ---------- กดค้างที่การ์ด = ทางลัด (config.longPress) ---------- */
// เช่น กดค้างการ์ด Fuel Logger 0.5 วิ → เปิดฟอร์มเติมน้ำมันทันที
let pressTimer = null;
let pressFired = false;
document.addEventListener('pointerdown', (e) => {
  const card = e.target.closest('a.app, a.tab');
  const app = card && APPS.find((a) => a.path === card.getAttribute('href') && a.longPress);
  pressFired = false;
  if (!app) return;
  card.classList.add('pressing');
  pressTimer = setTimeout(() => {
    pressFired = true;
    card.classList.remove('pressing');
    navigator.vibrate?.(12);
    location.href = app.longPress;
  }, 500);
});
const cancelPress = () => { clearTimeout(pressTimer); document.querySelectorAll('.app.pressing, .tab.pressing').forEach((c) => c.classList.remove('pressing')); };
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => document.addEventListener(ev, cancelPress));
document.addEventListener('scroll', cancelPress, true);
// กดค้างจนเปิดทางลัดแล้ว ไม่ต้องเปิดหน้าแอปซ้ำ
document.addEventListener('click', (e) => { if (pressFired && e.target.closest('a.app, a.tab')) { e.preventDefault(); e.stopPropagation(); pressFired = false; } }, true);
document.addEventListener('contextmenu', (e) => { if (e.target.closest('a.app, a.tab')) e.preventDefault(); });

/* ---------- จัดหน้า: ลากเรียง/ซ่อน widget หน้าแรก 📌 3 ธ.ค. 2026 ---------- */
// widget = <section data-w="…"> ใน #board (index.html) · เข้าโหมด: กดค้างการ์ด 0.5 วิ หรือปุ่ม "จัดหน้า" ท้ายหน้า
// ลากที่ปุ่ม ⋮⋮ (ใช้ได้ทั้งนิ้วและเมาส์) · ปุ่มตา = ซ่อน/โชว์ · กด "เสร็จ" = จำใน localStorage hub.widgets {order, off}
// section ที่ยังไม่มีข้อมูล (attribute hidden) ยังซ่อนตามเดิม ตำแหน่งจำไว้ให้ · widget ใหม่ที่ยังไม่อยู่ในลำดับ → ต่อท้าย
const Widgets = (() => {
  const KEY = 'hub.widgets';
  const board = $('#board');
  const home = $('#home');
  const scroller = $('#homeScroll');
  const DEFAULT = $$('#board > [data-w]').map((s) => s.dataset.w);
  const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const GRIP = SVG('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3.4"/>');
  const EYE = SVG('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>');
  const EYE_OFF = SVG('<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6"/>');
  const sec = (id) => board.querySelector(`:scope > [data-w="${id}"]`);
  const editing = () => home.classList.contains('editing');

  function apply({ order = DEFAULT, off = [] } = store.get(KEY, {})) {
    const ids = order.filter((id) => sec(id));
    DEFAULT.forEach((id, k) => { if (!ids.includes(id)) ids.splice(Math.min(k, ids.length), 0, id); });
    ids.forEach((id) => { const s = sec(id); board.append(s); s.classList.toggle('w-off', off.includes(id)); });
  }
  const current = () => ({
    order: $$('#board > [data-w]').map((s) => s.dataset.w),
    off: $$('#board > [data-w].w-off').map((s) => s.dataset.w),
  });
  function paintTools() {
    $$('#board > [data-w]').forEach((s) => {
      let t = s.querySelector(':scope > .w-tools');
      if (!editing()) { t?.remove(); return; }
      if (!t) { t = document.createElement('div'); t.className = 'w-tools'; s.append(t); }
      const off = s.classList.contains('w-off');
      t.innerHTML = `<button type="button" class="w-eye" aria-label="${off ? 'โชว์' : 'ซ่อน'}การ์ดนี้">${off ? EYE_OFF : EYE}</button>
        <button type="button" class="w-grip" aria-label="ลากเพื่อเรียง">${GRIP}</button>`;
    });
  }
  function setEdit(on) {
    home.classList.toggle('editing', on);
    $('#boardBar').hidden = !on;
    paintTools();
    if (on) navigator.vibrate?.(12); else store.set(KEY, current());
  }

  // ซ่อน/โชว์ · ปุ่มแถบล่าง
  board.addEventListener('click', (e) => {
    const eye = e.target.closest('.w-eye');
    if (!eye) return;
    eye.closest('[data-w]').classList.toggle('w-off');
    paintTools();
  });
  $('#boardEdit').addEventListener('click', () => setEdit(true));
  $('#boardDone').addEventListener('click', () => setEdit(false));
  $('#boardReset').addEventListener('click', () => { apply({ order: DEFAULT, off: [] }); paintTools(); });

  // กดค้างการ์ด 0.5 วิ = เข้าโหมดจัดหน้า (ขยับนิ้วเกิน 8px = กำลังเลื่อนหน้า → ยกเลิก)
  let lp = null;
  let lpFired = false;
  const lpCancel = () => { clearTimeout(lp?.t); lp = null; };
  board.addEventListener('pointerdown', (e) => {
    lpFired = false;
    if (editing() || e.button || !e.target.closest('[data-w]')) return;
    lp = { x: e.clientX, y: e.clientY, t: setTimeout(() => { lp = null; lpFired = true; setEdit(true); }, 500) };
  });
  board.addEventListener('pointermove', (e) => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) lpCancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => board.addEventListener(ev, lpCancel));
  scroller.addEventListener('scroll', lpCancel, { passive: true });
  // นิ้วที่กดค้างจนเข้าโหมดแล้ว ปล่อยมาไม่ต้องเปิดการ์ด
  board.addEventListener('click', (e) => { if (lpFired) { lpFired = false; e.preventDefault(); e.stopPropagation(); } }, true);
  board.addEventListener('contextmenu', (e) => e.preventDefault());

  // ลากเรียง: การ์ดลอยตามนิ้ว (position:fixed) · กรอบเส้นประบอกตำแหน่งที่จะวาง · ชิดขอบจอ = เลื่อนหน้าเอง
  let drag = null;
  board.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.w-grip');
    if (!g || !editing()) return;
    e.preventDefault();
    const s = g.closest('[data-w]');
    const r = s.getBoundingClientRect();
    const ph = document.createElement('div');
    ph.className = 'w-ph';
    ph.style.height = `${r.height}px`;
    s.after(ph);
    Object.assign(s.style, { width: `${r.width}px`, left: `${r.left}px`, top: `${r.top}px` });
    s.classList.add('w-drag');
    drag = { s, ph, dy: e.clientY - r.top, y: e.clientY, id: e.pointerId };
    try { g.setPointerCapture(e.pointerId); } catch { /* ไม่รองรับก็ลากได้ */ }
    navigator.vibrate?.(8);
    requestAnimationFrame(autoScroll);
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.y = e.clientY;
    drag.s.style.top = `${e.clientY - drag.dy}px`;
    place();
  });
  const drop = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { s, ph } = drag;
    drag = null;
    ph.replaceWith(s);
    s.classList.remove('w-drag');
    s.removeAttribute('style');
  };
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
  // ย้ายกรอบเส้นประไปก่อนการ์ดตัวแรกที่จุดกึ่งกลางอยู่ต่ำกว่านิ้ว · การ์ดที่ขยับเลื่อนแบบนุ่ม (FLIP)
  function place() {
    const items = $$('#board > [data-w]:not(.w-drag)').filter((w) => w.offsetHeight);
    const ref = items.find((w) => { const r = w.getBoundingClientRect(); return drag.y < r.top + r.height / 2; }) || null;
    if (ref ? ref.previousElementSibling === drag.ph : !items.some((w) => w.compareDocumentPosition(drag.ph) & Node.DOCUMENT_POSITION_PRECEDING)) return;
    const before = new Map(items.map((w) => [w, w.getBoundingClientRect().top]));
    if (ref) board.insertBefore(drag.ph, ref); else board.append(drag.ph);
    if (reduceMotion) return;
    items.forEach((w) => {
      const d = before.get(w) - w.getBoundingClientRect().top;
      if (d) w.animate([{ translate: `0 ${d}px` }, { translate: '0 0' }], { duration: 240, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    });
  }
  function autoScroll() {
    if (!drag) return;
    const edge = 90;
    const H = innerHeight;
    const v = drag.y < edge ? -(edge - drag.y) / 6 : drag.y > H - edge ? (drag.y - (H - edge)) / 6 : 0;
    if (v) { scroller.scrollTop += v; place(); }
    requestAnimationFrame(autoScroll);
  }

  apply();
  return { apply, setEdit };
})();

/* ---------- เปลี่ยนหน้าให้สมูท ---------- */
// ชื่อแอปบนการ์ดที่กดเท่านั้นที่ได้ view-transition-name (ห้ามซ้ำในหน้า) แล้วเลื่อนไปเป็นหัวข้อของแอป
document.addEventListener('click', (e) => {
  const card = e.target.closest('a.app');
  if (!card) return;
  document.querySelectorAll('.app-name').forEach((n) => { n.style.viewTransitionName = ''; });
  const name = card.querySelector('.app-name');
  if (name) name.style.viewTransitionName = 'app-title';
}, true);
// โหลดหน้าแอปเก็บไว้ล่วงหน้า กดแล้วเปิดได้ทันที · ทำหลังซิงก์เสร็จ ไม่แย่งเน็ตตอนเปิดแอป
let prefetched = false;
function prefetchApps() {
  if (prefetched) return;
  prefetched = true;
  setTimeout(() => {
    for (const a of APPS) {
      // แชตเป็นแค่หน้าครอบ iframe (ไม่มี styles.css / app.js) โหลดแค่หน้าเดียว
      for (const href of a.summary ? [a.path, `${a.path}styles.css`, `${a.path}app.js`] : [a.path]) {
        const l = document.createElement('link');
        l.rel = 'prefetch';
        l.href = href;
        document.head.appendChild(l);
      }
    }
  }, 800);
}

/* ---------- สรุปตอนเช้าอัตโนมัติ ---------- */
const BRIEF_KEY = 'alpha.lastBrief';
function morningBrief() {
  if (!settings.morningBrief) return;
  const now = new Date();
  if (now.getHours() < 5) return;
  const today = now.toDateString();
  if (store.get(BRIEF_KEY, '') === today) return;
  if (!Object.values(results).some((r) => r.summary)) return;
  store.set(BRIEF_KEY, today);
  const go = () => {
    hideSync();
    if (voiceMode === 'device') bumpListen();
    openReport();
    // iPhone อาจไม่ยอมให้เล่นเสียงเองโดยไม่ได้แตะ ถ้าไม่ได้ก็แสดงสรุปอย่างเดียว (โหมด Siri ไม่สลับแอปเอง)
    if (voiceMode === 'device') setTimeout(() => { fromBrief = true; $('#speakBtn').click(); }, 700);
  };
  // รอหน้า welcome ปิดก่อน แล้วค่อยเปิดหน้าสรุป
  const wait = () => ($('#sync').hidden ? setTimeout(go, 300) : setTimeout(wait, 200));
  wait();
}

/* ---------- ตัวละครมีอารมณ์ (alpha-face.js) ---------- */
// หน้าแรก + avatar หน้าสรุป เปลี่ยนอารมณ์ตามสรุป · หน้าซิงก์ = ท่าทำงาน
const faces = []; // ตัวละครแบบรูปเดิม (alpha-face.js) ไม่ใช้บนหน้าแรกแล้ว · อารมณ์ยังคำนวณไว้ให้หน้ารายงาน
let curEmotion = null;
function setEmotion(e) {
  if (e === curEmotion) return;
  curEmotion = e;
  // ระหว่างที่ตัวละครทำหน้าตอบคำสั่งอยู่ (flashEmotion) จำอารมณ์ไว้ก่อน แล้วค่อยเปลี่ยนตอนหมดเวลา
  if (!flashing) faces.forEach((f) => f.setEmotion(e));
}

/* ---------- เริ่ม ---------- */
// ข้อความคงที่ในหน้า HTML ดึงจาก messages.js
$('#syncSkip').textContent = M.sync.skip;
// ไอคอน (Font Awesome) + ตัวละครที่ไม่เปลี่ยนตามข้อมูล
for (const id of ['reportBack', 'settingsBack', 'logQueueBack']) $(`#${id}`).innerHTML = icon('arrow-left');
$('#settingsBtn').innerHTML = sic('gear');
$('#speakBtn').innerHTML = sic('speaker');
$('#rpAvatar').innerHTML = Char.bot('general', charCfg);
renderModeBtn();
Char.applyMotion(charCfg);
renderHome();
renderTasks();
loadUsage();
// widget Alpha PC: อัปเดตสถานะ/ค่าคอมทุก 10 วิ ตอนเปิดหน้าอยู่ (เบาๆ ไม่ sync ตัวละคร)
setInterval(() => { if (document.visibilityState === 'visible') loadUsage(true); }, 10000);
loadTasks();
if (location.hash === '#report') openReport({ push: false });
else if (location.hash === '#settings') openSettings();
else if (needWelcome()) showSync();
document.documentElement.classList.remove('welcome'); // ส่งต่อจากสคริปต์ใน <head> ให้ hub คุมเอง
logPerf('first render', performance.now());
ready.then(() => renderHome()); // ประโยคพร้อมแล้ว: ใส่อารมณ์ตัวละครตามสรุป
refresh();
renderPending();
flushLogQueue();
$('#moreReport').addEventListener('click', (e) => { const l = e.currentTarget.dataset.link; if (l) location.href = l; else openReport(); });
