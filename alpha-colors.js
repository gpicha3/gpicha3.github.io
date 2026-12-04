// สีของหน้า Alpha (v4 Soft Cream · #88) 📌 (5 ธ.ค. 2026): บอสตั้งเองได้ 2 สี
//   Primary   = ปุ่มหลัก · แท็บที่เลือก · ตัวเลข/ป้ายเด่น
//   Secondary = แถบเป็นช่อง · เส้นกราฟ · สวิตช์ · พื้นไอคอน · แต้มสีพื้นหลังนิด ๆ
// ชุดสำเร็จรูป 10 แบบ (PRESETS) หรือเลือกเอง · เก็บที่ localStorage "alpha.colors" = { id, p, s }
// โหลดใน <head> ต่อจาก alpha-theme.js (สคริปต์ธรรมดา) · คำนวณ token สีให้ทั้งโหมดสว่าง/มืด แล้วใส่ที่ <html>
// ไอคอนแอปที่เลือก (alpha.icons = { hub, chat }) เปลี่ยน <link rel="apple-touch-icon"> ที่นี่ด้วย
(function () {
  'use strict';
  var KEY = 'alpha.colors', ICON_KEY = 'alpha.icons';

  // กันซูมทุกหน้า (5 ธ.ค. 2026 · บอสขอ): iPhone ไม่สน user-scalable=no ในเว็บแอป → กันถ่างนิ้ว (gesture*/2 นิ้ว) เอง
  // แตะสองทีซูม: touch-action: manipulation ที่ <html> · ไฟล์นี้โหลดทุกหน้า (Hub · แชต · Fuel · Finance · หน้าบน PC ใช้ก๊อปเดียวกัน)
  (function noZoom() {
    var stop = function (e) { e.preventDefault(); };
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) { document.addEventListener(t, stop, { passive: false }); });
    document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
    document.documentElement.style.touchAction = 'manipulation';
    var vp = document.querySelector('meta[name="viewport"]');
    if (vp && !/user-scalable=no/.test(vp.content)) vp.content += ', maximum-scale=1, user-scalable=no';
  })();
  var PRESETS = [
    ['cream', 'Soft Cream', '#2A241E', '#A3846A'], ['mocha', 'Mocha', '#3B2A20', '#C08457'], ['sage', 'Sage', '#24332A', '#7FA37A'],
    ['ocean', 'Ocean', '#16324F', '#5B8DB8'], ['lavender', 'Lavender', '#2E2548', '#9C8BD6'], ['rose', 'Rose', '#4A2233', '#E08DA6'],
    ['sunset', 'Sunset', '#C2461C', '#F2B06B'], ['mint', 'Mint', '#0F5F58', '#6CC5B0'], ['berry', 'Berry', '#6B2480', '#E58FB9'], ['mono', 'Mono', '#111111', '#8A8A8A'],
  ];
  var DEF = { id: 'cream', p: '#2A241E', s: '#A3846A' };
  var HEX = /^#[0-9a-f]{6}$/i;
  function get() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (c && HEX.test(c.p) && HEX.test(c.s)) return { id: c.id || 'custom', p: c.p, s: c.s };
    } catch (e) { /* ignore */ }
    return { id: DEF.id, p: DEF.p, s: DEF.s };
  }
  function rgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function hex(a) { return '#' + a.map(function (v) { return Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0'); }).join(''); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v + (y[i] - v) * t; })); }   // t = ส่วนของ b
  function lum(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function onColor(h) { return contrast(h, '#FFFFFF') >= contrast(h, '#1A1612') ? '#FFFFFF' : '#1A1612'; }
  function readable(c, bg) { var x = c; for (var i = 0; i < 20 && contrast(x, bg) < 4.5; i++) x = mix(x, lum(bg) > 0.4 ? '#000000' : '#FFFFFF', 0.12); return x; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  // token สีทั้งชุดของโหมดนั้น (Fuel / Finance เรียกใช้ไปแปลงเป็นชื่อ token ของแอปเอง)
  function tokens(dark) {
    var c = get();
    var bg = dark ? mix('#17140F', c.s, 0.07) : mix('#F6F2EC', c.s, 0.07);
    var card = dark ? mix('#2B251F', c.s, 0.05) : '#FFFDF9';
    var pri = dark ? (lum(c.p) < 0.1 ? mix('#F3ECE2', c.s, 0.12) : mix(c.p, '#FFFFFF', 0.2)) : c.p;
    var sec = dark ? mix(c.s, '#FFFFFF', 0.12) : c.s;
    var ink = dark ? '#F3ECE2' : '#2A241E';
    var v = {
      '--bg': bg, '--mesh': bg, '--pri': pri, '--on-pri': onColor(pri), '--sec': sec, '--sec-ink': readable(sec, card),
      '--sec-soft': rgba(sec, dark ? 0.18 : 0.16), '--card': dark ? rgba(card, 0.86) : rgba(card, 0.86), '--card-solid': card,
      '--brand': readable(pri, card), '--brand-2': readable(mix(pri, sec, 0.35), card), '--pink': sec, '--halo': rgba(pri, 0.3),
      '--grad': pri, '--ink': ink, '--strong': ink, '--lav': dark ? '#ADA294' : '#6E6457', '--dim': dark ? '#9A8F82' : '#776C5F',
      '--line': dark ? 'rgba(255,240,220,.08)' : 'rgba(42,36,30,.08)', '--surface': dark ? rgba(card, 0.9) : rgba(card, 0.9),
      '--surface-2': mix(bg, ink, 0.04), '--well': mix(bg, ink, 0.05), '--glass': dark ? rgba(card, 0.88) : rgba(card, 0.88),
      '--glass-line': dark ? 'rgba(255,240,220,.08)' : 'rgba(255,255,255,.9)', '--tab-bg': dark ? rgba(card, 0.8) : rgba(card, 0.78),
      '--hero-bg': card, '--hero-line': dark ? 'rgba(255,240,220,.08)' : 'rgba(255,255,255,.9)',
      '--shadow': dark ? '0 18px 40px -12px rgba(0,0,0,.7),0 4px 10px -4px rgba(0,0,0,.4)' : '0 18px 40px -12px rgba(74,56,36,.26),0 4px 10px -4px rgba(74,56,36,.1)',
      '--ic-a': mix(bg, sec, dark ? 0.34 : 0.26), '--ic-b': mix(bg, pri, dark ? 0.22 : 0.12), '--ic-c': mix(bg, mix(sec, pri, 0.4), dark ? 0.3 : 0.2), '--ic-d': mix(bg, sec, dark ? 0.2 : 0.14),
    };
    return v;
  }
  // หน้า Alpha (Hub) + แชต: ใส่ token ที่ <html> ตรงๆ (แอปอื่นที่ไม่มี data-app-icon ใช้ tokens() เอง)
  function apply() {
    var root = document.documentElement;
    if (!root.hasAttribute('data-app-icon')) return;
    var v = tokens(root.getAttribute('data-alpha-mode') === 'dark');
    for (var k in v) root.style.setProperty(k, v[k]);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = v['--bg'];
  }
  var subs = [];
  function onChange(f) { subs.push(f); }
  function set(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* ignore */ } apply(); subs.forEach(function (f) { f(); }); }

  // ไอคอนแอป (หน้าจอโฮม iPhone อ่านตอนกด "เพิ่มไปยังหน้าจอโฮม")
  var HUB_ICONS = ['face', 'buddy', 'trio', 'letter', 'tiles', 'peek'], CHAT_ICONS = ['face', 'bubble', 'dots', 'duo', 'soft', 'peek'];
  function icons() {
    var c = {}; try { c = JSON.parse(localStorage.getItem(ICON_KEY) || '{}') || {}; } catch (e) { /* ignore */ }
    return { hub: HUB_ICONS.indexOf(c.hub) >= 0 ? c.hub : 'face', chat: CHAT_ICONS.indexOf(c.chat) >= 0 ? c.chat : 'face' };
  }
  // ไอคอน Face ใช้สีตัวละครห้อง Alpha (alpha.character.general.c) · มีไฟล์ครบ 10 สีของ Char.COLORS
  var FACE = ['8e5cf7', '12b5a0', '1e7bf2', 'f2389b', 'f0283e', 'ff6a1a', 'ff9a1f', 'ffc21f', '8a5a3b', 'f2f2f2'];
  function faceColor() {
    var h = ''; try { h = String(((JSON.parse(localStorage.getItem('alpha.character') || '{}') || {}).general || {}).c || '').replace('#', '').toLowerCase(); } catch (e) { /* ignore */ }
    return FACE.indexOf(h) >= 0 ? h : 'ff6a1a';
  }
  function iconPath(which, id) { return '/icons/app/' + which + '-' + id + (id === 'face' ? '-' + faceColor() : '') + '.png'; }
  function setIcons(c) { try { localStorage.setItem(ICON_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ } applyIcon(); }
  // which = 'hub' (หน้า Alpha) หรือ 'chat' (หน้า /chat/) ตาม data-app-icon ของ <html>
  function applyIcon() {
    var which = document.documentElement.getAttribute('data-app-icon'); if (!which) return;
    var href = iconPath(which, icons()[which]);
    var l = document.querySelector('link[rel="apple-touch-icon"]'); if (l) l.href = href;
  }

  window.AlphaColors = { PRESETS: PRESETS, get: get, set: set, apply: apply, tokens: tokens, onChange: onChange, mix: mix, icons: icons, setIcons: setIcons, iconPath: iconPath, applyIcon: applyIcon, HUB_ICONS: HUB_ICONS, CHAT_ICONS: CHAT_ICONS };
  apply(); applyIcon();
  // สลับสว่าง/มืดแล้วคำนวณสีใหม่ (alpha-theme.js ตั้ง data-alpha-mode)
  try { new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-alpha-mode'] }); } catch (e) { /* ignore */ }
})();
