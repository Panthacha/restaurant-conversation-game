# Peach Star Pig — Virtual Pet Asset Collection

ชุดต้นแบบสัตว์เลี้ยง 3D Kawaii สำหรับระบบเติบโตและแต่งตัวในเกม

## Character identity

- หมูน้อยสีพีช จมูกและท้องสีครีม
- ดวงตาสีฟ้า หูด้านในสีคอรัล หางเกลียว
- กีบสีน้ำตาลเข้มและปานรูปดาวสีทองที่แก้มซ้าย
- รูปลักษณ์เดียวกันต่อเนื่องตั้งแต่ Baby ถึง Super Pet

## Files

- `pets/`: ตัวสัตว์เลี้ยง 5 Level, PNG โปร่งใส 512×768
- `items/`: ไอคอนสินค้าแยกชิ้น, PNG โปร่งใส 512×512
- `overlays/`: ไฟล์พร้อมวางทับตัว Level 4, PNG โปร่งใส 512×768
- `sheets/`: แผ่นรวมเสื้อผ้าและเครื่องประดับ
- `concepts/`: Character Evolution Master และ Fashion Theme Board
- `previews/`: ตัวอย่างการประกอบชิ้นจริง 4 ธีม
- `manifest.json`: รายการไฟล์ slot ลำดับ layer และ scale เริ่มต้นของแต่ละ Level

## Runtime composition

วาดชิ้นที่อยู่ด้านหลังก่อน ตามด้วยตัวสัตว์ แล้วจึงวาดเสื้อผ้าและเครื่องประดับด้านหน้า:

`aura → back → tail → pet → lower → upper/full → neck → face → head → feet`

ไฟล์ใน `overlays/` ใช้ canvas และตำแหน่งเดียวกับตัวสัตว์ 512×768 จึงวางที่ `(0, 0)` ได้ทันทีสำหรับ Level 4 ส่วน Level อื่นให้ scale กลุ่มเครื่องแต่งกายรอบ anchor `(256, 691)` โดยใช้ค่า `outfitScale` ใน manifest เป็นจุดเริ่มต้น

ช่อง `full` ควรแทนที่ `upper` และ `lower` เพื่อป้องกันชุดเดรสหรือชุดเอี๊ยมซ้อนกับเสื้อ/กางเกง

## Production note

คอลเลกชันนี้เป็น raster asset ต้นแบบที่ประกอบได้จริง เหมาะสำหรับระบบร้านค้าและระบบแต่งตัวแบบ 2D overlay หากต้องการ animation หลายท่า ควรกำหนด skeleton/anchor เพิ่มสำหรับแต่ละ pose แล้วสร้าง overlay ของทุกชิ้นตาม pose เดียวกัน
