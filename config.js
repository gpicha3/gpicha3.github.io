// รายการแอปทั้งหมดใน Hub — เพิ่มแอปใหม่ที่ไฟล์นี้ไฟล์เดียว (ดูขั้นตอนใน CLAUDE.md)
//
// id        ชื่อสั้นไม่ซ้ำ ใช้เป็น key ของ cache
// name      ชื่อที่แสดง
// desc      คำอธิบายสั้น ๆ
// path      ที่อยู่ของแอป (ต้องอยู่ใต้ gpicha3.github.io/<ชื่อแอป>/ ถึงจะเปิดในหน้าต่าง Hub เดิมได้)
// icon      ไอคอนสี่เหลี่ยม (แนะนำ 192×192)
// color     สีประจำแอปบนการ์ด
// summary   (ไม่บังคับ) ไฟล์ที่ export getSummary() ถ้าไม่มี การ์ดจะเป็นลิงก์ธรรมดา
// setupKey  (ไม่บังคับ) key ใน localStorage ที่แอปเก็บ Setup code ({url, k}) — ตั้งค่าได้ที่หน้าตั้งค่าของ Alpha ที่เดียว
// setupLink (ไม่บังคับ) ลิงก์ไปตั้งค่าการเชื่อมต่อ (ตอนนี้ = หน้าตั้งค่าของ Alpha)
// longPress (ไม่บังคับ) กดค้างที่การ์ดแล้วเปิดลิงก์นี้แทน (เช่น ฟอร์มเติมน้ำมัน)
// keywords  (ไม่บังคับ) คำที่ใช้สั่ง "เปิด …" จากช่องสั่งงาน
export default [
  {
    id: 'fuel-logger',
    name: 'Fuel Logger',
    desc: 'บันทึกน้ำมัน · ดูแลรถ',
    path: '/fuel-logger/',
    icon: '/fuel-logger/icons/icon-192.png',
    color: '#9ff0c4',
    summary: '/fuel-logger/summary.js',
    longPress: '/fuel-logger/#add',
    setupKey: 'fl.setup',
    setupLink: '/#settings',
    keywords: ['fuel', 'น้ำมัน', 'รถ'],
  },
  {
    id: 'finance-app',
    name: 'Finance',
    desc: 'รอบเงินเดือน · งบ · ผ่อน',
    path: '/finance-app/',
    icon: '/finance-app/icons/icon-192.png',
    color: '#d2c2ff',
    summary: '/finance-app/summary.js',
    setupKey: 'fa.setup',
    setupLink: '/#settings',
    keywords: ['finance', 'การเงิน', 'เงิน'],
  },
  {
    // หน้าแชตตัวจริงอยู่บน PC (repo alpha → app/) ผ่าน Tailscale · /chat/ ฝังด้วย iframe + ขึ้น "ออฟไลน์" ถ้า PC ปิด
    id: 'chat',
    name: 'แชต',
    desc: 'คุยกับ Alpha · Penny · Iris บน PC',
    path: '/chat/',
    icon: '/chat/icon-192.png',
    color: '#ff7ab6',
    keywords: ['chat', 'แชต', 'คุย', 'Alpha', 'Penny', 'Iris'],
  },
  {
    // งานค้าง/ไอเดีย/โปรเจกต์ จาก DB บน PC (repo alpha → app/tasks.html) · /tasks/ ฝังด้วย iframe เหมือนแชต
    // กล่อง "Tasks" หน้าแรกอ่าน /api/items/today (hub.js → loadTasks) · ?tab=today|open|todo|doing|done|all
    id: 'tasks',
    name: 'Tasks',
    desc: 'งานค้าง · ไอเดีย · โปรเจกต์',
    path: '/tasks/',
    icon: '/tasks/icon.svg',
    color: '#7C72F0',
    keywords: ['tasks', 'task', 'งาน', 'งานค้าง', 'ไอเดีย'],
  },
  {
    // หน้าที่บอททำจากแชต (แผน ตาราง สรุป) บน PC (repo alpha → app/pages/ · รายการจาก pages.json) · /pages/ ฝัง iframe เหมือน /tasks/
    // ?p=<ไฟล์>.html เปิดหน้านั้นตรงๆ · การ์ด "Pages" หน้าแรก (index.html → #pageSec)
    id: 'pages',
    name: 'Pages',
    desc: 'หน้าที่ Alpha · Penny · Iris ทำไว้',
    path: '/pages/',
    icon: '/pages/icon.svg',
    color: '#0EA5A4',
    keywords: ['pages', 'page', 'หน้า', 'แผน', 'สรุป'],
  },
  {
    // หน้าตัวอย่าง (mockup) ก่อนลงมือทำจริง · ข้อมูลตัวอย่างล้วน (repo สาธารณะ) · เพิ่ม mock ใหม่ที่ mock/index.html
    id: 'mock',
    name: 'Mock',
    desc: 'หน้าตัวอย่างก่อนทำจริง',
    path: '/mock/',
    icon: '/mock/icon.svg',
    color: '#ffb86b',
    keywords: ['mock', 'ม็อก', 'ตัวอย่าง'],
  },
];
