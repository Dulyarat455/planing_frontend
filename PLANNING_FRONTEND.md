# Planning for Lamination — Frontend

## สิ่งที่ทำ

- เปลี่ยนหน้าแรกของ Angular ให้เป็นบอร์ด Planning for Lamination ตามโครงสร้างของรูปในโฟลเดอร์ `image`
- แสดงตัวเลข Target Shot, Output Shot, Efficiency, ผล Stator / Rotor และจำนวนเครื่องตามสถานะ
- แสดงตารางเครื่อง A6–A12, B10–B13 และ C9–C13 พร้อม Stamping, Speed, QC, Stand By 1/2, Sorting Case, Balance และสถานะ
- ค้นหารหัสเครื่อง/งาน กรองกลุ่มเครื่อง และกรองสถานะได้
- คลิกช่องในตารางเพื่อเปิดตัวแก้ไขใต้ช่อง แล้วบันทึกเฉพาะข้อมูลช่องนั้น โดย Speed และ Target speed แก้แยกกัน
- ช่อง QC, Sorting Case และสถานะเลือกจาก dropdown; ช่องรหัสงานและตัวเลขพิมพ์ค่าได้
- ปรับตารางให้เป็นกระดานวางแผนแบบเรียบง่าย มีกรอบกระดาน หมุดสถานะ สีปากกา และพื้นผิวสีอ่อน
- เปลี่ยนตัวอักษรในตารางเป็นฟอนต์พิมพ์ขนาดใหญ่ อ่านชัดบนจอไลน์ผลิต และเพิ่มปุ่มเปิด/ออกโหมดตารางเต็มจอ (ใช้ Browser Fullscreen API พร้อม CSS fallback)
- โหมดเต็มจอจัดความสูงตารางให้เห็นครบ 18 แถวในจอเดียว โดยซ่อนส่วนค้นหาและคำอธิบายที่กินพื้นที่ และปรับขนาดแถวตามความสูงจอ
- โหมดเต็มจอเริ่มที่ตารางแผนเครื่องจักรเสมอ ใช้ `Menu Panel` สลับระหว่างตารางแผนเครื่องจักร งานรอและรายการติดตาม และรูปแนบ โดยแสดงทีละแผง แผงงานรอจัด 4 ตารางเป็นกริด 2×2 บนจอใหญ่และเรียงลงบนจอแคบ พร้อมเพิ่มขนาดหัวข้อทั้ง 4 ส่วนและฟอนต์ในตารางเต็มจอ
- `Menu Panel` ของทุกแผงแสดงการตั้งเวลาตารางเครื่องจักร งานรอ และ dropdown เลือกรูปเพื่อกำหนดเวลาค้างแยกทีละรูป เวลาแต่ละช่องกำหนดได้ 1–3600 วินาที ค่าเริ่มต้น 10 วินาที ปุ่ม `เริ่มวน` เริ่มที่แผงปัจจุบัน โดยถ้าเริ่มที่แผงรูปจะเริ่มที่รูปบนสุดในรายการ แล้ววนตามลำดับตารางเครื่องจักร → งานรอ → รูปแนบทีละรูป → ตารางเครื่องจักร ถ้าไม่มีรูปจะวนสองตาราง การคลิกหรือแตะจอ การสลับแผงเอง และการออกจากเต็มจอหรือเปลี่ยนหน้าจะหยุดการวน
- ปุ่ม `แนบรูปเต็มจอ` เปิดหน้าต่างจัดการรายการชื่อไฟล์ กด `ดูรูป` เพื่อเห็นตัวอย่างใต้ชื่อไฟล์ และใช้ปุ่มเลื่อนขึ้น/ลงเพื่อจัดลำดับที่จะแสดงตอนวน โดยรูปบนสุดจะแสดงก่อน ลำดับคงอยู่เมื่อโหลดรายการรูปใหม่ระหว่างเปิดหน้า Planning ผู้ใช้ที่ล็อกอินเพิ่มรูป JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB ต่อรูปและลบรูปที่เลือกได้ แผง `รูปแนบ` ในโหมดเต็มจอแสดงรูปตามสัดส่วนและมีปุ่มรูปก่อนหน้า/ถัดไป Frontend ใช้ `GET /api/board/fullscreen-images` ดึงรายการ, `POST /api/board/fullscreen-image` เพิ่มไฟล์ พร้อมชื่อจาก `X-Image-Name` และใช้ `GET` หรือ `DELETE /api/board/fullscreen-image/:id` สำหรับไฟล์ที่เลือก
- เฉพาะโหมดเต็มจอ แสดงภาพเครื่อง PRESS แบบ SVG/CSS ข้างเลขเครื่องเมื่อสถานะเป็น `กำลังผลิต`; มีโครงเสาคู่ ชุดขับและล้อด้านบน หัวกดเลื่อนลงหาชิ้นงานบนแท่น เมื่อเปลี่ยนสถานะภาพจะหายทันที และปิดการเคลื่อนไหวตาม `prefers-reduced-motion`
- ตารางทั้งโหมดปกติและเต็มจอเน้นสีทั้งแถวและแสดงไอคอนข้างเลขเครื่องเมื่อไม่ได้กำลังผลิต: รอเริ่มงานสีฟ้า, ต้องตรวจสอบสีส้มอ่อน, เครื่องว่างสีเทา
- ปรับป้ายในคอลัมน์ Status ให้ใช้สีพื้นเข้มต่างกันทั้งในโหมดปกติและเต็มจอ: กำลังผลิตเขียว, รอเริ่มงานน้ำเงิน, ต้องตรวจสอบส้ม, ว่างเทาเข้ม
- ข้อมูลตัวอย่างจากภาพระบุรหัสเครื่องได้ 16 เครื่อง จึงแสดงอีก 2 แถวเป็นช่องรอระบุรหัสเครื่องในโหมดเต็มจอ (ไม่สร้างรหัสเครื่องสมมติ)
- ปรับสี ระยะห่าง มุม และเงาของหน้าเว็บโดยรวมให้นุ่มขึ้น
- ปรับโทนสีทั้ง Planning, Report, navbar และ sidebar ให้มีน้ำเงินโรงงาน เทอร์ควอยซ์ และส้มอุ่นเป็นสีเน้น โดยยังคงพื้นข้อมูลสีอ่อนและตัวอักษรอ่านง่าย
- โหลด Noto Sans Thai จากไฟล์ `public/fonts/noto-sans-thai/NotoSansThai.ttf` ภายในโปรเจกต์; ไฟล์ `OFL.txt` อยู่โฟลเดอร์เดียวกัน ไอคอน Font Awesome ก็โหลดจาก `public/plugins` ภายในโปรเจกต์ ไม่ต้องใช้ CDN หรืออินเทอร์เน็ตที่เซิร์ฟเวอร์
- แก้ไขตัวเลขผลการผลิตได้
- เพิ่ม แก้ไข และลบรายการบอร์ดข้าง 4 ตารางตาม `../image/cap.png`: ENG REQUEST TRY DIE (Date, M/C, Die No., Mat'l), NEW DIE WAIT IPP (Die No., Part No., Approve, Wait Sale), DETAIL TRY SCRAP (Part No., Trial Spare, Shot Qty) และ DIE COMPLETE SHOT (Die No., Shot Qty, M/C) โดยคงสีของหน้า Planning และแปลงข้อมูลโน้ตเดิมใน localStorage ให้แสดงในตารางใหม่
- ปรับหน้าให้รองรับจอขนาดเล็ก โดยตารางสามารถเลื่อนแนวนอนได้
- ใช้แนวทาง Angular standalone component และสี/รูปแบบแผงข้อมูลที่สอดคล้องกับโปรเจกต์อ้างอิง `IssuePalletFinishGoods_frontend`
- แยกหน้า Planning เป็น `PlanningBoardComponent` และกำหนด route `/` กับ `/planning` ใน `app.routes.ts` โดย import component และใช้ `component:` ตรง ๆ ตามรูปแบบโปรเจกต์อ้างอิง; `AppComponent` แสดง sidebar บน Planning/Report และแสดงหน้าผ่าน `router-outlet`
- เพิ่ม `ReportComponent` ที่ route `/report` สำหรับประวัติการแก้ค่าเครื่องจักร พร้อมคอลัมน์ Timestamp, M/C No., Field, Before, After, Name, Emp No., Section และ Group
- เมื่อบันทึกการแก้ช่องบน Planning ระบบจะเพิ่มประวัติเฉพาะกรณีค่ามีการเปลี่ยนจริง โดยเก็บค่าเดิม/ค่าใหม่และข้อมูลผู้บันทึก ณ เวลานั้น
- หน้า Report มีตัวกรอง เครื่องจักร, Field, Section, Group, วันที่, ประเภทข้อมูล และค้นหาข้อความ พร้อมส่งออก CSV ของรายการที่กรอง
- หน้า Report มีฟอร์มข้อมูลผู้บันทึก Name, Emp No., Section (PD/QC/PC) และ Group (General/Lamination/Stator) สำหรับใช้กับการแก้ไขครั้งต่อไป
- Navbar มีปุ่มเปิด–ปิด sidebar ทั้งบนจอใหญ่และมือถือ; เมนูมือถือปิดเมื่อเลือกหน้า กดฉากหลัง หรือกด Esc
- หน้า SignIn ตัวอย่างรับ EmpNo กับรหัสผ่านในแท็บรหัสพนักงาน หรือรับรหัสบัตรเพียงช่องเดียวในแท็บ RFID โดยแสดง Name, Group, Section และ Role ตัวอย่างในการ์ดพนักงานของ sidebar พร้อมปุ่ม Logout สีแดง

## ขอบเขตข้อมูล

บอร์ด Planning และ Report ยังใช้ข้อมูลตัวอย่างในเบราว์เซอร์ ข้อมูลเริ่มต้นถอดจากภาพบอร์ดเพื่อออกแบบหน้าจอ ลายมือบางส่วนในภาพอ่านไม่ชัด จึงต้องตรวจสอบข้อมูลจริงอีกครั้งก่อนใช้ในการผลิต ส่วนหน้า SignIn และการจัดการผู้ใช้เชื่อมกับ `planing_backend` แล้ว

การแก้ไขจะถูกเก็บใน `localStorage` ของเบราว์เซอร์ ภายใต้คีย์ `lamination-planning-mock-v1` ข้อมูลจึงไม่ซิงก์ข้ามเครื่องหรือผู้ใช้ และอาจหายเมื่อเคลียร์ข้อมูลเบราว์เซอร์

ประวัติการเปลี่ยนค่าอยู่ใน `planning_change_logs_v1` และข้อมูลผู้บันทึกอยู่ใน `planning_operator_v1` ภายใน `localStorage` เช่นกัน หน้า Report มีรายการตัวอย่างติดป้าย “ตัวอย่าง” เพื่อแสดงรูปแบบหน้าจอ หากยังไม่กรอก Name/Emp No. รายการใหม่จะบันทึกผู้บันทึกเป็น “ยังไม่ระบุ” / “—” รายการนี้เป็น mockup ไม่ใช่ audit log ที่เชื่อถือได้สำหรับงานจริง

Sidebar แสดงบนหน้า Planning และ Report ทันที และแสดงข้อมูลพนักงานจากผลล็อกอินเมื่อมี session ส่วนหน้า `/signIn` แสดงแบบเต็มพื้นที่ ค่า `planning_token` ใน `localStorage` ใช้แสดงสถานะล็อกอินของ Navbar และ Sidebar

หน้า `/signIn` มีแอนิเมชัน CSS ของเครื่อง stamping และรองรับ `prefers-reduced-motion` ใน `SignInComponent` เมธอด `signInEmployee()` ใช้ `HttpClient` ส่ง `{ empNo, password }` ไปที่ `POST /api/user/signIn` และ `signInRfid()` ส่ง `{ rfId }` ไปที่ `POST /api/user/signInRfId` ทั้งสองเมธอดใช้ URL จาก `src/config.ts` และส่งผลที่สำเร็จให้ `PlanningAuthService.acceptLogin()` เพื่ออัปเดตสถานะล็อกอิน `AuthService` จะเก็บ token, id, name, empNo, role, group, section, RFID และ status ด้วยคีย์ขึ้นต้น `planning_` ใน `localStorage` รวมทั้ง `planning_user_v1` สำหรับแสดงข้อมูลใน Sidebar โดยไม่เก็บรหัสผ่าน ปุ่ม Logout ลบข้อมูล session แล้วพาไปหน้า SignIn

หน้า `/signUp` เรียก `POST /api/user/list` ใน `SignUpComponent.loadUsers()` และ `POST /api/user/create` ใน `SignUpComponent.createUser()` ทั้งสองคำขอใช้ `HttpClient` และ URL จาก `src/config.ts` หน้าใช้ role ใน session เพื่อจำกัดการใช้งานให้ Admin และโหลดรายชื่อใหม่เมื่อสร้างผู้ใช้สำเร็จ

## ไฟล์ที่เกี่ยวข้อง

- `src/app/planning-board/planning-board.component.ts` — โมเดลข้อมูลตัวอย่าง การค้นหา/กรอง การแก้ไข และการเก็บข้อมูล

- `src/app/sign-in/sign-in.component.*` — หน้า SignIn แบบสองช่องทาง พร้อมคำขอ API ใน component และภาพสาย stamping
- `src/app/planning-board/planning-board.component.html` — หน้าบอร์ด ตาราง ฟอร์มแก้ไข และรายการด้านข้าง
- `src/app/planning-board/planning-board.component.css` — รูปแบบหน้าบอร์ด responsive layout และแอนิเมชัน

- สไตล์ตารางงานรอและรายการติดตามข้างบอร์ดอยู่ใน `src/app/planning-board/planning-board.component.css` โดยตรง
- `src/app/report/report.component.*` — หน้าประวัติการเปลี่ยนค่า ตัวกรอง ฟอร์มผู้บันทึก และส่งออก CSV
- `src/app/services/machine-change-log.service.ts` — เก็บประวัติและข้อมูลผู้บันทึก mockup ใน `localStorage`
- `src/app/app.component.*` — ตัวคุมการแสดง sidebar ตามหน้า พร้อม `router-outlet`
- `src/app/navbar/`, `src/app/sidebar/` — ส่วน header และ sidebar ของ layout
- `src/app/sign-up/sign-up.component.*` — หน้าจัดการผู้ใช้พร้อมคำขอ API โหลดรายชื่อและสร้างผู้ใช้ใน component
- `src/app/services/planning-auth.service.ts` — อัปเดตสถานะล็อกอินและให้ข้อมูลผู้ใช้ใน session แก่ component ที่ใช้งานร่วมกัน
- `src/app/services/auth.service.ts` — เก็บและลบข้อมูล session ใน `localStorage`
- `src/app/app.routes.ts`, `src/app/app.config.ts` — route `/`, `/planning`, `/report` พร้อม `provideRouter`
- `src/index.html`, `src/styles.css`, `angular.json` — ชื่อหน้า สไตล์พื้นฐาน base path และโหลด Font Awesome จากไฟล์ในโปรเจกต์

ฟอนต์ Noto Sans Thai และ Font Awesome (รวมไฟล์ webfont) อยู่ใน `public/` และถูกคัดลอกไปกับ build จึงไม่ต้องเรียก CDN เมื่อแสดงหน้า Planning
- `src/main.ts` — bootstrap Angular โดยไม่โหลด Chart ที่หน้า mockup นี้ไม่ได้ใช้

## การรัน

ในโฟลเดอร์ `planing_frontend` ใช้ `npm.cmd start` บน PowerShell ที่มีนโยบายห้ามรัน `npm.ps1` แล้วเปิด URL ที่ Angular CLI แสดง (ปกติ `http://localhost:4200/`)

หลังเพิ่มการจัดการหลายรูปและการวนรูป `npm.cmd run build` ผ่านโดยมีคำเตือนเรื่องขนาด initial bundle และ CSS ของบอร์ด

ชุดทดสอบ ChromeHeadless ผ่าน 34 รายการ ครอบคลุม sidebar และข้อมูลพนักงานบน Planning/Report, route และฟอร์ม SignIn, การล็อกอินด้วยรหัสพนักงาน/RFID และการบันทึก session, การจัดการผู้ใช้ผ่าน SignUp, ตารางงานรอและการแปลงข้อมูลโน้ตเดิม, การสลับแผงในโหมดเต็มจอ, การเปิดตัวอย่าง เพิ่ม ลบ จัดลำดับ เลื่อน และวนรูป, จังหวะ Material กับหัวกด และการบันทึก change log คำขอ SignIn, SignUp และรูปแนบใช้ HTTP mock

## ส่วนที่ยังต้องต่อ Backend

แทนที่ข้อมูลตัวอย่างและ `localStorage` ด้วย service เรียก API สำหรับแผนเครื่องจักร, รายการบอร์ดข้าง, ผลการผลิต, ข้อมูลผู้ใช้งานจากระบบพนักงาน และ change log ที่บันทึกฝั่งเซิร์ฟเวอร์ พร้อมกำหนดสิทธิ์แก้ไขและการอัปเดตข้อมูลร่วมกันตามระบบจริง
