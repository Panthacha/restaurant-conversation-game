# Fantasy Pet World — Runtime Asset System

ชุด Asset นี้เป็นระบบภาพแบบแยก Layer สำหรับหน้า `/pet` ของเกม ไม่ใช่เพียงภาพตัวอย่าง

## สัตว์เลี้ยง

- `peach-star-pig` — Starter Pet ฟรี
- `skyflare-dragon` — สัตว์ปลดล็อก 2,200 เหรียญ
- `moonwhisker-cat` — สัตว์ปลดล็อก 1,800 เหรียญ

แต่ละตัวมี Asset ร่างเปล่า 5 Level ที่ `runtime/level-1` ถึง `runtime/level-5` และใช้ Canvas เดียวกันขนาด 512×768

## เสื้อผ้าและจุดยึด

- เสื้อผ้า 36 ชิ้นมี Overlay แยกตาม Pet และ Level
- ขนาด Level 1–5 คือ XS, S, M, L และ XL
- ทุก Overlay อยู่บน Canvas 512×768 และวางที่ `(0, 0)` ได้ทันที
- ลำดับการวาด: `aura → back → tail → pet → lower → upper/full → neck → face → head → feet`
- `full` ขัดแย้งกับ `upper` และ `lower` เพื่อไม่ให้ชุดซ้อนผิดตำแหน่ง
- ไอเทมที่ชนกับเขา ปีก หู หรือหางของบางสายพันธุ์ถูกระบุว่าไม่รองรับใน `catalog.json`

## Metadata

`catalog.json` ระบุ Pet ID, Item ID, หมวด, Slot, ราคา, Level ที่รองรับ, Pet ที่รองรับ, จุดยึด และรูปแบบ Asset Path

## ตรวจสอบและสร้างใหม่

รัน `npm run build-pet-assets` เพื่อสร้าง Runtime Asset และบอร์ด QA ใหม่

บอร์ดตรวจสอบอยู่ที่ `qa/level-fit-board.png` ครอบคลุม 3 สายพันธุ์ × 5 Level

