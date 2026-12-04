# Alpha (repo gpicha3.github.io)

หน้ารวมแอปส่วนตัว "Alpha" ที่ https://gpicha3.github.io/ (ชื่อ repo และ URL ยังเป็น gpicha3.github.io) เป็นไอคอนเดียวบนหน้าจอโฮม iPhone แล้วเข้าแต่ละแอปจากที่นี่

- static ล้วน ไม่มี build tool ไม่มี service worker (ตั้งใจ)
- `manifest.webmanifest` ใช้ `start_url: "/"` และ `scope: "/"` แอปใต้ `/<ชื่อแอป>/` จึงเปิดในหน้าต่าง Hub เดิม ไม่เด้งไป Safari
- ทุกแอปใต้โดเมนนี้ใช้ localStorage ร่วมกัน (origin เดียวกัน) → key ของ Hub ขึ้นต้นด้วย `hub.` เสมอ และห้ามเขียนทับ key ของแอปอื่น

## ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `config.js` | รายการแอปทั้งหมด (แก้ที่นี่ที่เดียวเมื่อเพิ่มแอป) |
| `hub.js` | หน้าแรก (สรุปประจำวัน + popup, usage, แจ้งเตือน, แถบเมนูล่าง), หน้า welcome (HUD), หน้ารายงาน, หน้าตั้งค่า (+ ตั้งค่าตัวละคร), โหลด summary แบบขนาน + cache + timeout ต่อแอป, จับเวลาทุก request |
| `soft.css` | ธีม Soft Indigo ของหน้า Alpha (โหลดต่อจาก styles.css · เปลี่ยน token สีของทุกหน้าซ้อน + หน้าแรกแบบใหม่) · สว่าง/มืดตาม `alpha.mode` |
| `alpha-character.js` | ตัวละครลูกบอลไล่สี 1 ห้องแชต = 1 ตัว (general/money/projects) · ตารางสี/ตาต้องตรงกับ repo alpha → `app/bot.js` และ `ops/api.ts` |
| `v4.css` · `alpha-colors.js` | 📌 (5 ธ.ค. 2026 · #88) โทน v4 Soft Cream (โหลดต่อจาก soft.css) · การ์ดตัวเลขใหญ่ปัดซ้ายขวาหน้าแรก (`hub.js` → `renderCards`) · สี Primary/Secondary + ชุดสำเร็จรูป 10 แบบ คำนวณ token ใส่ `:root` (`localStorage alpha.colors`) · ไอคอนแอปให้เลือก Hub 5 / Chat 5 จาก `icons/app/*.png` (`alpha.icons` · iPhone อ่านตอน "เพิ่มไปยังหน้าจอโฮม" เท่านั้น) |
| `icons.js` | ไอคอน Font Awesome Free (CC BY 4.0) ฝังเป็น SVG · `icon('house')` |
| `commands.js` | คำสั่งสำเร็จรูปของช่องสั่งงาน (ช่องสั่งงานเอาออกจากหน้าแรกแล้ว บอสสั่งงานผ่านแชต · ไฟล์ยังอยู่ ยังไม่มีที่เรียกใช้) |
| `messages.js` | ข้อความบนหน้าจอของ AI (ผู้หญิง ลงท้าย ค่ะ/คะ) |
| `messages/th.json` | ประโยคสรุปแบบพูดทั้งหมด (ตาราง key อยู่ที่ `messages/README.md`) |
| `speech.js` | แต่งประโยคสรุปจาก `facts` ของแต่ละแอป: เลือก key, สุ่มแบบ seed รายวัน, กันซ้ำ, หัว/ท้าย |
| `alpha-face.js` | ตัวละครมีอารมณ์ (SVG วาดทับรูป) · ตำแหน่งตา/ปากอยู่ใน `FACE` ที่เดียว |
| `log/parse.js` | แกะข้อความจดรายรับรายจ่าย (+ เสียง → ตัวเลข) ไม่แตะ DOM · เทสต์: `node --test tests/parse.test.mjs` |
| `log/categories.js` + `data/categoryWords.th.json` | คำ → หมวด (คำยาวก่อน · คำที่บอสสอนใน `alpha.learnedCategory` มาก่อน) |
| `log/card.js` | การ์ดยืนยันก่อนจด / การ์ดถามก่อนลบ |
| `log/sheet.js` | ส่งไป Apps Script (doPost) · คิวตอนเน็ตหลุด `alpha.logQueue` · ประวัติ 5 ชุด `alpha.logHistory` · รหัส `alpha.logWrite` |
| `styles.css` | ธีมออโรร่า ม่วง-ชมพู รองรับ safe-area |
| `templates/summary.template.js` | template สำหรับ summary.js ของแอปใหม่ |
| `mock/` | เมนู "Mock" (หน้าตั้งค่า → หมวด "สำหรับ dev" · ย้ายจากท้ายหน้าแรก 📌 2 ธ.ค. 2026) · `index.html` เด้งไปตัวจริงบน PC (`<chat.url origin>/app/mock/` = repo alpha `app/mock/` · แก้แล้วเห็นทันที ไม่ต้อง push) · ยังไม่ตั้ง chat.url หรือเปิด `?local` = ชุดสำรองในนี้ (อาจเก่า) · ข้อมูลตัวอย่างล้วน · localStorage ขึ้นต้น `mock.` 📌 (29 พ.ย. 2026) |

localStorage ที่ Alpha ใช้: `hub.cache.v1` (ผลสรุปล่าสุด) · `hub.tease` / `hub.listens` (แซว) · `alpha.logWrite` / `alpha.logQueue` / `alpha.logHistory` / `alpha.learnedCategory` (จดรายรับรายจ่าย) · `hub.voice` (โหมดเสียง) · `hub.speech.v1` (ประโยคที่ใช้ล่าสุดของแต่ละ key) · `alpha.settings` (ตั้งค่า) · sessionStorage `hub.session` (มี = แอปเปิดค้างอยู่ ไม่โชว์หน้า welcome ซ้ำ) · `hub.perf` (เวลาโหลด 30 ครั้งล่าสุด แสดงท้ายหน้าตั้งค่า) ·
`alpha.theme` (ธีมสี — ตอนนี้ใช้กับ fuel-logger/finance-app เท่านั้น หน้า Alpha ใช้ Soft Indigo เสมอ · ดูตาราง apps ใน `alpha-theme.js`) ·
`alpha.character` (สี/ตา/ลอย/กะพริบของตัวละคร + `at` เวลาแก้ล่าสุด · ซิงก์กับ PC ที่ `/api/character` → repo alpha `data/character.json`) ·
📌 (5 ธ.ค. 2026 · #88) ตัวละครเป็นแบบแบน: เพิ่ม `s` (ทรง 8 แบบ `Char.SHAPES`) + `c` (สี hex · `Char.COLORS` 10 สี) ต่อห้อง · ตาราง SHAPES ต้องตรงกับ alpha `app/bot.js` และรายชื่อใน `ops/api.ts` `cleanCharacter`
`hub.usage` (usage % ล่าสุดจาก PC `/api/usage` แสดงตอน PC ปิด) · `hub.tasks` (งานวันนี้ล่าสุดจาก `/api/items/today`) · ที่อยู่ PC มาจาก `chat.url` (ตั้งที่หน้าตั้งค่า → การเชื่อมต่อ → แชตน้องอัล · หน้า /chat/ ใช้ key เดียวกัน)

PC (repo alpha `ops/api.ts`) อนุญาตให้ origin `https://gpicha3.github.io` เรียกได้เฉพาะ `/api/usage` `/api/character` `/api/items/today` และ `/api/hud` (CORS)

**Alpha PC / HUD** 📌 (30 พ.ย. 2026 · #43): การ์ด "Alpha PC" หน้าแรก (แทนกล่อง Usage เดิม) = `hub.js` → `loadUsage/renderUsage` อ่าน `/api/hud` (สถานะบอท idle/working/waiting · ห้อง · usage · CPU RAM GPU ดิสก์) ทุก 10 วิ · PC เก่าที่ยังไม่มี `/hud` = ใช้ `/api/usage` · cache `hub.hud` `hub.usage` · ออฟไลน์ = การ์ดเทา + จุดแดง · CSS `.pcw` ท้าย `soft.css` · ปุ่ม "เปิด HUD เต็มจอ" → `hud/index.html` ฝัง iframe ของ PC `app/hud-mobile.html` (โครงเดียวกับ `/tasks/`) · จอรองบน PC = `app/hud.html`

**Tasks** 📌 (30 พ.ย. 2026): `tasks/index.html` ฝัง iframe ของ PC `app/tasks.html` (ก๊อปโครงจาก `/chat/` · ส่ง `?hub=dark|light` และ `?tab=` ต่อให้) ·
กล่อง "งานวันนี้ (Tasks)" หน้าแรก = `hub.js` → `loadTasks/renderTasks` อ่าน `/api/items/today` · cache `hub.tasks` (PC ปิด = แสดงอันล่าสุด + "ข้อมูลเมื่อ") · งานหมวดเงิน PC ส่งมาแค่จำนวน ไม่ส่งชื่อ
**แถบเมนู + จัดหน้า** 📌 (3 ธ.ค. 2026): แถบล่าง = กระจกลอยแบบ finance-app (5 แท็บเท่ากัน แชตไม่ยกสูง · `.tab-glider` ไล่ม่วง→ชมพู · ลากนิ้วเลือกแท็บได้) → `hub.js` renderTabbar/markTab/goTab/tabDrag · CSS ใน soft.css ·
widget หน้าแรก = `<section data-w>` ใน `#board` · กดค้าง 0.5 วิ หรือปุ่ม "จัดหน้า" ท้ายหน้า → ลาก ⋮⋮ เรียง / ปุ่มตา ซ่อน → `hub.js` Widgets · จำใน `hub.widgets` {order, off} · การ์ด Usage (เกจ Weekly/5 ชม. `#gaugeSec`) กลับมาเป็น widget แยกจาก Alpha PC (ข้อมูลเดียวกัน `hub.usage`)
**Pages** 📌 (2 ธ.ค. 2026): `pages/index.html` ฝัง iframe ของ PC `app/pages/` (หน้ารวมจาก `pages.json` · โครงเดียวกับ `/tasks/` · `?p=<ไฟล์>.html` เปิดหน้านั้นตรงๆ · ต่อ `?hub=` + `&t=` กันแคช) · การ์ด "หน้าที่บอททำ (Pages)" หน้าแรก = `#pageSec` ใน index.html (ลิงก์คงที่ ไม่ได้ดึงข้อมูล) · CSS `.pages-card` ใน soft.css
จุดเขียว "Alpha Online" / ปุ่มแชต = เรียก `/api/usage` สำเร็จ

ไฟล์อื่น: `alpha-theme.js` (ธีม 6 ชุด โหลดใน head) · `assets/alpha-character.png` (ตัวละคร ห้ามแก้หน้า/ผม) ·
`assets/alpha-shirt-mask.png` (mask เฉพาะเสื้อ ใช้ tint สีตามธีม)

## ขั้นตอนเพิ่มแอปเข้า Hub

1. **เพิ่ม entry ใน `config.js`**: `id`, `name`, `desc`, `path`, `icon`, `color` (+ `keywords` สำหรับสั่ง "เปิด …")
2. **ถ้าต้องการการ์ดสรุป/แจ้งเตือน**: ก๊อป `templates/summary.template.js` ไปเป็น `<แอป>/summary.js` แล้วใส่ `summary` และ `setupLink` ใน config
   - contract: `export async function getSummary()` คืน
     `{ app, title, stats: [{label, value, unit}], alerts: [{level: "urgent"|"soon"|"info", text, dueDate, link}], facts?: {...}, brief?: string[], needsSetup?: true }`
   - `facts` = ข้อมูลดิบ (ตัวเลข/สถานะ) สำหรับสรุปแบบพูด **แอปไม่ส่งประโยค** hub เป็นที่เดียวที่แปลงเป็นประโยค (`speech.js` + `messages/th.json`)
     finance-app: `{ left, perDay, daysToPayday, over, prevOver, prevLeft, installments: [{days, count, total}], lastInstallments: [name],`
       `payday: {days, date, ttb, cc, total, fallback}, makeLeft, makeOutThisCycle, stockValue, stockPnl, savingsTotal, foodActual, foodOver, foodBudget }`
       (payday = ยอดเตรียมวันเงินเข้า จาก Fix cost: ttb + บิลบัตร "CC - …" · fallback = ยังไม่มีบิลบัตร ใช้ยอดจาก Installments)
     fuel-logger: `{ fuelLow, kmPerL, reminders: [{type: service|appt|tax|insurance|act, days, byKm?, leftKm?, near?}] }`
     แอปใหม่ที่อยากมีประโยคพูด: เพิ่ม key ใน `messages/th.json` + ส่วนเลือก key ใน `speech.js` → `compose()` และใส่ id ใน `SPEECH_APPS` (hub.js)
     แอปที่ไม่มี facts: hub อ่าน `alerts[].text` ต่อท้ายเป็น "เรื่องอื่นๆ"
   - ช่องเสริมของ alert: `items: [{text, link}]` = รายการย่อย (Alpha แสดงบรรทัดเดียว กดแล้วกาง) ·
     `kind: "payday", lines: [{label, amount, items?: [{label, amount}]}], total, note?` = ยอดเตรียมวันเงินเข้า (Alpha แสดงทุกบรรทัด + ยอดรวม · บรรทัดที่มี items แตะกางได้) ·
     `kind: "pace", amount` = Alpha ซ่อนถ้า amount < เกณฑ์ในหน้าตั้งค่า (`alpha.settings.paceMin`, ค่าเริ่มต้น 100)
   - เรื่องเงิน/งวดผ่อนทั้งหมดมาจาก finance-app ที่เดียว (fuel-logger ส่งเฉพาะเรื่องรถ)
   - ใช้สูตรตัวเดียวกับแอป ห้ามเขียนซ้ำ ถ้าสูตรปนอยู่กับโค้ดหน้าจอ ให้แยกเป็นไฟล์ที่ไม่แตะ DOM (เช่น `core.js`) แล้วให้ทั้งแอปและ summary.js ใช้ร่วมกัน
   - ยังไม่ตั้งค่า → คืน `{ needsSetup: true }` · โหลดไม่สำเร็จ → `throw` (Hub แสดงการ์ด OFFLINE ให้เอง หน้าอื่นไม่พัง)
   - `link` ใช้ hash เปิดหน้าในแอปได้ เช่น `/fuel-logger/#loan` (แอปต้องอ่าน `location.hash` ตอนเปิด)
   - ถ้าแอปมี service worker อย่าลืมเพิ่ม `summary.js` และไฟล์สูตรใน ASSETS แล้ว bump ชื่อ cache
3. **เพิ่มปุ่มกลับ Hub ในแอป**: ลิงก์ไป `/` (ดูตัวอย่าง `.hub-back` ใน fuel-logger / finance-app) วางให้กลมกลืนกับ UI เดิม ไม่บังของเดิม
4. **แอปต้อง deploy ใต้ `gpicha3.github.io/<ชื่อแอป>/`** (GitHub Pages ของ repo ชื่อเดียวกัน) ถ้าอยู่โดเมนอื่น ให้เป็นการ์ดลิงก์ธรรมดา ไม่ใส่ `summary` (import ข้ามโดเมนและ localStorage คนละ origin ใช้ไม่ได้)

## ทดสอบในเครื่อง

ต้องเสิร์ฟให้ path เหมือนบน GitHub Pages: Hub อยู่ที่ `/` และแต่ละแอปอยู่ที่ `/<ชื่อแอป>/`
เช่นสร้างโฟลเดอร์ทดสอบที่มี symlink ของไฟล์ Hub + โฟลเดอร์แอป แล้ว `python3 -m http.server`

## หมายเหตุ iPhone

- ไอคอนบนหน้าจอโฮมแต่ละอันมี storage แยกกัน ติดตั้ง Hub ใหม่แล้วต้องวาง setup code ในแต่ละแอป (ผ่าน Hub) อีกครั้ง
- ไมค์ใช้ Web Speech API ถ้าเครื่องไม่รองรับ จะแนะนำให้ใช้ปุ่มไมค์บนคีย์บอร์ดแทน
- เสียงอ่านมี 2 โหมด (เลือกในหน้ารายงาน เก็บใน `hub.voice`): เสียงในเครื่อง (`speechSynthesis`) หรือ Siri ผ่านคำสั่งลัด
  `shortcuts://run-shortcut?name=Alpha พูด&input=text&text=…` คำสั่งลัดต้องมีแอคชัน "พูดข้อความ" ที่รับอินพุตคำสั่งลัด
  (หน้าเว็บใช้เสียง Siri เองไม่ได้) ชื่อคำสั่งลัดตั้งที่ `messages.js` → `voice.shortcutName`
