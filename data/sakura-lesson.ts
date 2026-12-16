import type { Question } from "@/lib/types";

export const sakuraVocabulary = [
  "familiar with", "recommend", "set", "exactly", "try something new",
  "vegetarian", "spicy", "kind", "in a hurry", "instead",
  "on the side", "fresh", "hearing", "soft", "rice",
  "salmon", "tuna", "cucumber", "roll", "cut",
];

export const sakuraGoals = [
  { title: "ต้อนรับลูกค้า", sample: "Good evening! Right this way, please." },
  { title: "แนะนำเมนูตามความต้องการ", sample: "I'd recommend the Avocado Cucumber Roll." },
  { title: "รับและยืนยันออเดอร์อย่างสุภาพ", sample: "Certainly. One tuna nigiri without wasabi." },
];

export type QuestionPair = {
  skill: Question["skill"];
  cefr: string;
  before: [prompt: string, correct: string, distractors: string[], explanation: string];
  after: [prompt: string, correct: string, distractors: string[], explanation: string];
};

// Each row measures the same learning goal in the two forms.
const questionPairs: QuestionPair[] = [
  { skill: "conversation", cefr: "A1",
    before: ["Good evening. Do you have a table for one?", "Good evening! Right this way, please.", ["Sit anywhere.", "Bring me the menu.", "I want a table."], "ตอบรับตำแหน่งที่นั่งด้วยคำทักทายและเชิญอย่างสุภาพ"],
    after: ["Hello. Is there a table for two?", "Hello! Please follow me.", ["Find it yourself.", "I'd like to pay.", "Bring us two seats."], "Please follow me ใช้เชิญให้ลูกค้าเดินตามไปที่โต๊ะ"],
  },
  { skill: "vocab", cefr: "A2",
    before: ["What does “recommend” mean in “What do you recommend?”", "แนะนำ", ["จอง", "ตัด", "คิดเงิน"], "recommend หมายถึงแนะนำสิ่งที่น่าลอง"],
    after: ["“I'd recommend this sushi set.” What is the chef doing?", "แนะนำชุดซูชิ", ["ยกเลิกออเดอร์", "เสิร์ฟเครื่องดื่ม", "ขอให้ลูกค้าจ่ายเงิน"], "I'd recommend… ใช้เสนอเมนูที่เหมาะกับลูกค้า"],
  },
  { skill: "conversation", cefr: "B1",
    before: ["I'm vegetarian. What would you recommend?", "I'd recommend the Avocado Cucumber Roll.", ["The tuna nigiri is a good choice.", "Try the salmon roll.", "You should order salmon roe."], "โรลอะโวคาโดแตงกวาเป็นตัวเลือกที่ตรงกับคำขอในเกม"],
    after: ["I don't eat fish. Could you suggest a sushi roll?", "The Avocado Cucumber Roll would be a good choice.", ["I recommend the salmon roll.", "Try tuna nigiri instead.", "I'd suggest the salmon nigiri."], "แนะนำเมนูจากวัตถุดิบที่ตรงกับเงื่อนไขของลูกค้า"],
  },
  { skill: "vocab", cefr: "A2",
    before: ["“Could I have the sauce on the side?” What does the customer want?", "แยกซอสจากจานหลัก", ["เพิ่มซอสลงในจาน", "อุ่นซอส", "เปลี่ยนชนิดซอส"], "on the side หมายถึงเสิร์ฟแยกจากจานหลัก"],
    after: ["The customer wants the wasabi “on the side.” Where should it go?", "แยกไว้ข้างจาน", ["ใต้ข้าว", "บนหน้าปลา", "ผสมลงในข้าว"], "on the side คือจัดแยกไว้ให้ลูกค้าเลือกเติมเอง"],
  },
  { skill: "conversation", cefr: "A2",
    before: ["I'd like one tuna nigiri, without wasabi, please.", "Certainly. One tuna nigiri without wasabi.", ["One tuna nigiri with extra wasabi.", "One salmon nigiri without wasabi.", "Two tuna nigiri."], "ทวนจำนวน ชนิดอาหาร และคำขอไม่ใส่วาซาบิ"],
    after: ["Could I have a salmon nigiri, with the wasabi on the side?", "Of course. One salmon nigiri, with the wasabi separate.", ["One tuna nigiri with wasabi.", "Two salmon nigiri.", "One salmon nigiri with wasabi on top."], "ยืนยันเมนูและทวนว่าจะแยกวาซาบิ"],
  },
  { skill: "vocab", cefr: "B1",
    before: ["Which fish is in a “tuna nigiri”?", "ปลาทูน่า", ["ปลาแซลมอน", "กุ้ง", "ปู"], "tuna คือปลาทูน่า"],
    after: ["Which fish is in a “salmon roll”?", "ปลาแซลมอน", ["ปลาทูน่า", "กุ้ง", "ปู"], "salmon คือปลาแซลมอน"],
  },
];

export type SakuraForm = "pre" | "post";
export const sakuraQuestions = makeLessonForms("r1", questionPairs);

export function makeLessonForms(id: string, pairs: QuestionPair[]): Record<SakuraForm, Question[]> {
  const build = (form: SakuraForm) => pairs.map(({ skill, cefr, before, after }, index) => {
    const [prompt, correct, distractors, explain] = form === "pre" ? before : after;
    return { id: `${id}-${form}-${index+1}`, form, skill, cefr, prompt, choices: [correct, ...distractors], answer: 0, explain };
  });
  return { pre: build("pre"), post: build("post") };
}
