import dialogueData from "@/data/dialogues.json";
import restaurantData from "@/data/restaurants.json";
import type { DialogueTree } from "./types";

// The model answer and original cue are read from the shipped restaurant scenes.
// Role-play can vary the customer's phrasing without changing the learning objective.
const exercises = [
  ["r1-greet", "r1", "r1", "start", "ต้อนรับลูกค้า", "สวัสดีค่ะ/ครับ เชิญทางนี้เลย", ["Right this way"]],
  ["r1-recommend", "r1", "r1", "menu", "แนะนำอาหารชุด", "ขอแนะนำชุดซูชิปลาแซลมอน เป็นเมนูยอดนิยมค่ะ/ครับ", ["recommend", "set"]],
  ["r1-vegetarian", "r1", "r1", "ask_diet", "แนะนำเมนูมังสวิรัติ", "ขอแนะนำโรลอะโวคาโดแตงกวา เป็นเมนูมังสวิรัติค่ะ/ครับ", ["recommend", "vegetarian"], { cue: "I don't eat meat or fish. What can I order?", task: "แนะนำเมนูมังสวิรัติให้ลูกค้า", rubric: "Politely suggest the Avocado Cucumber Roll or a clearly suitable vegetarian option available in the scene. Do not suggest fish or meat." }],
  ["r2-drink", "r2", "r2", "start", "เสนอเครื่องดื่ม", "ยินดีต้อนรับค่ะ/ครับ รับเครื่องดื่มก่อนมั้ยคะ/ครับ", ["start you off with"]],
  ["r2-signature", "r2", "r2", "drinks", "แนะนำเมนูประจำร้าน", "เมนูประจำร้านคือพิซซ่ามาร์เกริตา มีมะเขือเทศ มอซซาเรลลา และโหระพา", ["signature dish"]],
  ["r2-vegetarian", "r2", "r2", "margherita", "ตอบเรื่องพิซซ่ามังสวิรัติ", "ใช่ค่ะ/ครับ พิซซ่ามาร์เกริตาของเราเป็นมังสวิรัติ", ["vegetarian"], { cue: "I'm vegetarian. Can I have the Margherita pizza?", task: "ยืนยันว่าพิซซ่ามาร์เกริตาเป็นมังสวิรัติ", rubric: "Confirm politely that this restaurant's Margherita is vegetarian. A short yes in context or explaining it has no meat is acceptable." }],
  ["r3-describe", "r3", "r3", "describe", "อธิบายเมนูและรสชาติ", "เป็นสลัดมะละกอดิบใส่ปูเค็ม รสเปรี้ยวและเผ็ด", ["sour", "spicy"]],
  ["r3-spice", "r3", "r3", "spice", "อธิบายระดับความเผ็ด", "หนึ่งเม็ดเผ็ดน้อย สามเม็ดจะเผ็ดมาก", ["mild", "spicy"]],
  ["r3-allergy", "r3", "r3-mai", "start", "รับมือคำแจ้งเรื่องแพ้อาหาร", "ขอบคุณที่แจ้งค่ะ/ครับ ขอเช็กกับทางครัวก่อน", ["check with the kitchen"], { cue: "I have a peanut allergy. Can you check my order?", task: "รับฟังแล้วบอกว่าจะเช็กกับครัวก่อน อย่ารับปากว่าสั่งได้ทันที", rubric: "Acknowledge the allergy and say they will verify ingredients or preparation with the kitchen. An unverified guarantee or saying to pick out peanuts must not pass." }],
  ["r4-breakfast", "r4", "r4-chloe", "start", "บอกเวลาเสิร์ฟอาหารเช้า", "ยังทันค่ะ/ครับ เราเสิร์ฟอาหารเช้าถึงสิบเอ็ดโมง", ["serve breakfast", "until"]],
  ["r4-tea", "r4", "r4", "drink", "แนะนำเครื่องดื่มคู่ขนม", "ขอแนะนำชาเอิร์ลเกรย์ รสเบาเข้ากับเบอร์รีได้ดีค่ะ/ครับ", ["suggest", "pairs"]],
  ["r4-candle", "r4", "r4", "occasion", "ตอบคำขอในโอกาสพิเศษ", "ได้เลยค่ะ/ครับ จะเพิ่มเทียนให้ ฝากสุขสันต์วันเกิดด้วยนะคะ/ครับ", ["add a candle"], { cue: "It's my sister's birthday. Could you put a candle on the dessert?", task: "ตอบรับว่าจะเพิ่มเทียนบนขนม", rubric: "Politely confirm adding a candle to the dessert. Birthday wishes are optional." }],
  ["r5-ingredients", "r5", "r5", "recommend", "บอกส่วนประกอบเบอร์เกอร์", "มีเนื้อแผ่น ชีส ผักกาดหอม และมะเขือเทศ ในขนมปังปิ้ง", ["comes with", "patty", "bun"]],
  ["r5-wait", "r5", "r5-hank", "time", "แจ้งเวลารอ", "ประมาณสิบนาทีค่ะ/ครับ เราหั่นและทอดมันฝรั่งเมื่อได้รับออเดอร์", ["about ten minutes", "fry"]],
  ["r5-lettuce", "r5", "r5", "hold", "ยืนยันการปรับออเดอร์", "ได้เลยค่ะ/ครับ ชีสเบอร์เกอร์หนึ่งที่ไม่ใส่ผักกาดหอม รับอะไรเพิ่มไหมคะ/ครับ", ["without lettuce"], { cue: "One cheeseburger, please. Could you hold the lettuce?", task: "ยืนยันเมนูและบอกว่าจะไม่ใส่ผักกาดหอม", rubric: "Confirm the cheeseburger without lettuce. Natural alternatives like no lettuce, leave the lettuce off, or hold the lettuce count." }],
] as const;

const dialogues = dialogueData as unknown as Record<string, DialogueTree>;
export const SPEAKING_PROMPTS = exercises.map(([id, restaurant, dialogue, nodeId, label, th, focus, roleplay]) => {
  const node = dialogues[dialogue][nodeId];
  const customer = restaurantData.find(item => item.id === restaurant)?.customers.find(guest => (guest.dialogue ?? restaurant) === dialogue);
  return { id, restaurant, label, th, focus, roleplay, cue: roleplay?.cue ?? node.text, text: node.choices![0].text, customer };
});

export const CLIP_SECONDS = 10;
export const SAMPLE_RATE = 16000;
export const WAV_LIMIT = 44 + SAMPLE_RATE * 2 * CLIP_SECONDS;

export type VoiceFeedback = {
  status: "clear" | "practice" | "unclear";
  heard: string;
  summary: string;
  tips: { word: string; tip: string }[];
  goal?: "met" | "partial" | "missed" | "not_assessed";
};
