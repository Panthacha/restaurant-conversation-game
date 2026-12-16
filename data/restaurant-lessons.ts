import restaurants from "./restaurants.json";
import vocabulary from "./vocab.json";
import { makeLessonForms, sakuraGoals, sakuraQuestions, sakuraVocabulary, type QuestionPair } from "./sakura-lesson";
import type { VocabEntry } from "@/lib/types";

type LessonKey = "r1" | "r2" | "r3" | "r4" | "r5";
type Goal = { title: string; sample: string };
type Exercise = [prompt: string, answer: string, ...distractors: string[]];

function vocabPair(cefr: string, before: string, after: string, [answer, ...distractors]: string[], explanation: string): QuestionPair {
  return { skill: "vocab", cefr, before: [before, answer, distractors, explanation], after: [after, answer, distractors, explanation] };
}

function dialoguePair(cefr: string, [first, a, ...wrongA]: Exercise, [second, b, ...wrongB]: Exercise, explanation: string): QuestionPair {
  return { skill: "conversation", cefr, before: [first, a, wrongA, explanation], after: [second, b, wrongB, explanation] };
}

const material: Record<LessonKey, {
  slug: string; title: string; color: string; goals: Goal[];
  words?: string[]; extra?: VocabEntry[]; questions: ReturnType<typeof makeLessonForms>;
}> = {
  r1: {
    slug: "sakura-sushi", title: "ฝึกเป็นเชฟที่ร้านซูชิ", color: "from-rose-100",
    goals: sakuraGoals, words: sakuraVocabulary, questions: sakuraQuestions,
  },
  r2: {
    slug: "bella-trattoria", title: "แนะนำพิซซ่าและพาสต้าให้ลูกค้า", color: "from-orange-100",
    goals: [
      { title: "แนะนำเมนูขึ้นชื่อ", sample: "Our signature dish is the wood-fired Margherita pizza." },
      { title: "บอกวัตถุดิบและรสชาติ", sample: "It has tomato, mozzarella and fresh basil." },
      { title: "ทวนคำขอพิเศษ", sample: "Certainly. Spaghetti al dente with extra Parmesan on top." },
    ],
    extra: [{ word: "wood-fired", th: "อบด้วยเตาฟืน", level: "r2", topic: "cooking", cefr: null }],
    questions: makeLessonForms("r2", [
      vocabPair("B1", "What is a “signature dish”?", "“Our signature dish is Margherita pizza.” Why is the server mentioning it?", ["เป็นเมนูขึ้นชื่อของร้าน", "เป็นรายการเครื่องดื่ม", "เป็นเมนูที่หมดแล้ว", "เป็นอาหารของลูกค้าอีกโต๊ะ"], "signature dish คือเมนูเด่นที่เป็นเอกลักษณ์ของร้าน"),
      vocabPair("B2", "How is pasta cooked if it is “al dente”?", "“Please cook my spaghetti al dente.” What texture does the customer want?", ["สุกแต่ยังหนึบเล็กน้อย", "ต้มจนนิ่มเละ", "แห้งและกรอบ", "ยังดิบอยู่"], "al dente คือสุกแต่ยังมีแรงต้านเล็กน้อยเมื่อกัด"),
      vocabPair("A2", "“Add basil on top.” Where should it go?", "“I’d like Parmesan on top.” Where should the cheese go?", ["วางด้านบนอาหาร", "เสิร์ฟแยกถ้วย", "ซ่อนไว้ใต้จาน", "ผสมลงในซอส"], "on top หมายถึงวางหรือโรยด้านบนอาหาร"),
      dialoguePair("A2", ["What do you recommend if I like mushrooms?", "I’d suggest our Mushroom Pizza.", "The Margherita has basil.", "Sparkling water, please.", "Could I have the bill?"], ["I’d like a classic pizza with mozzarella and basil.", "Our Margherita pizza would be a good choice.", "Our Mushroom Pizza comes with mushrooms.", "I’d like to order water.", "We only serve dessert."], "เลือกเมนูให้ตรงกับวัตถุดิบที่ลูกค้าต้องการ"),
      dialoguePair("A2", ["Is the tomato sauce very spicy?", "No, the tomato sauce is mild.", "Yes, it has mozzarella.", "The pasta is fresh.", "No, it’s not crispy."], ["I’d like spaghetti that isn’t spicy. What do you suggest?", "I’d suggest the Spaghetti Pomodoro. The sauce is mild.", "Try our chilli spaghetti.", "I can add extra chilli.", "How about sparkling water instead?"], "ตอบเรื่องระดับความเผ็ดโดยตรง และเสนอเมนูรสอ่อน"),
      dialoguePair("A2", ["Could I have extra Parmesan on top?", "Certainly. I’ll add extra Parmesan on top.", "Certainly. No cheese at all.", "One extra plate of basil.", "I’ll bring the bill."], ["I’d like my spaghetti al dente, please.", "Of course. I’ll make sure it’s cooked al dente.", "I’ll cook it until it’s very soft.", "I’ll bring a pizza instead.", "I’ll leave out the tomato sauce."], "ทวนคำขอพิเศษเพื่อยืนยันว่าเข้าใจตรงกัน"),
    ]),
  },
  r3: {
    slug: "spicy-market", title: "อธิบายรสชาติและรับออเดอร์ส้มตำ", color: "from-lime-100",
    goals: [
      { title: "อธิบายส่วนผสมและรสชาติ", sample: "It’s a green papaya salad with salted crab." },
      { title: "ยืนยันระดับความเผ็ด", sample: "Of course. I’ll make it mild with one chili." },
      { title: "รับฟังข้อจำกัดเรื่องวัตถุดิบ", sample: "Thank you for letting me know. Let me check with the kitchen." },
    ],
    words: ["flavors", "describe", "raw", "prefer", "suggest", "allergic", "made without", "sweet and sour", "not used to", "mild", "garlic", "chili", "dried shrimp", "salted crab", "peanuts", "palm sugar", "fish sauce", "lime", "papaya", "pound"],
    questions: makeLessonForms("r3", [
      vocabPair("B1", "What does “mild” mean in “I’d like it mild”?", "“Can you make a mild papaya salad?” How spicy should it be?", ["เผ็ดน้อย", "เผ็ดมาก", "เปรี้ยวจัด", "หวานจัด"], "mild ใช้บอกว่ารสไม่จัดหรือเผ็ดน้อย"),
      vocabPair("A2", "What does “raw” mean in “Is the crab raw?”", "What does the customer mean by “Are these vegetables raw?”", ["ยังไม่ผ่านการปรุงสุก", "ผ่านการทอดแล้ว", "เผ็ดมาก", "เสิร์ฟพร้อมข้าว"], "raw หมายถึงดิบหรือยังไม่ผ่านการปรุงสุก"),
      vocabPair("B1", "“Can it be made without peanuts?” What is the request?", "“Could you make the salad without peanuts?” What does the customer want?", ["ทำโดยไม่ใส่ถั่วลิสง", "เพิ่มถั่วลิสง", "เสิร์ฟถั่วลิสงเพิ่มแยกถ้วย", "เปลี่ยนถั่วลิสงเป็นน้ำมะนาวโดยอัตโนมัติ"], "without ระบุวัตถุดิบที่ลูกค้าขอให้ไม่ใส่"),
      dialoguePair("A2", ["What’s in the Som Tam Poo?", "It’s a green papaya salad with salted crab.", "It’s made with pasta and cheese.", "No, it isn’t seasonal.", "I’ll bring the bill."], ["What’s in this Som Tam Thai?", "It has green papaya, dried shrimp and lime.", "It has macarons and berries.", "It will be ready at noon.", "Please follow me to your table."], "บอกชื่อวัตถุดิบที่ใช้ในเมนูตามคำถามของลูกค้า"),
      dialoguePair("A2", ["Can you make my salad mild?", "Of course. I’ll use just one chili.", "Of course. I’ll add three more chilis.", "I’ll leave the lime out.", "I’ll serve it with extra fish sauce."], ["I like spicy food. Could I have three chilis?", "Certainly. I’ll make it with three chilis.", "I’ll make it mild with one chili.", "I won’t use chili.", "I’ll add more palm sugar."], "ยืนยันจำนวนพริกให้ตรงกับความต้องการ"),
      dialoguePair("B1", ["I’m allergic to peanuts. Can you check this dish?", "Thank you for telling me. I’ll check with the kitchen before taking your order.", "Just pick out any peanuts you see.", "A tiny piece won’t matter.", "Order it first and see."], ["I have a peanut allergy. Are peanuts used in this sauce?", "Thanks for letting me know. Let me verify the ingredients with the kitchen.", "I’m sure it’s fine. Go ahead.", "We’ll remove any peanuts after cooking.", "The sauce is not very spicy."], "ตอบรับอย่างสุภาพและตรวจสอบกับครัวก่อนตอบ ไม่เดาหรือรับประกัน"),
    ]),
  },
  r4: {
    slug: "lumiere-cafe", title: "แนะนำของหวานและเครื่องดื่มคู่กัน", color: "from-violet-100",
    goals: [
      { title: "แนะนำของหวานตามฤดูกาล", sample: "This season we’re serving a Berry Macaron Tower." },
      { title: "บอกส่วนผสมและรสสัมผัส", sample: "Our pancakes are light and fluffy." },
      { title: "แนะนำเครื่องดื่มให้เข้ากับขนม", sample: "Earl Grey tea goes well with the berries." },
    ],
    extra: [{ word: "Earl Grey tea", th: "ชาเอิร์ลเกรย์", level: "r4", topic: "food", cefr: null }],
    questions: makeLessonForms("r4", [
      vocabPair("B1", "“Do you have any seasonal desserts?” What is the customer asking about?", "The café serves “seasonal berries.” When are these offered?", ["ตามฤดูกาล", "เฉพาะเวลาปิดร้าน", "เฉพาะเมื่อจองโต๊ะ", "ทุกวันเหมือนเดิมตลอดปี"], "seasonal หมายถึงมีตามช่วงฤดูกาล"),
      vocabPair("B1", "What does “fluffy” describe in “fluffy pancakes”?", "“Our cake is fluffy.” What is its texture like?", ["ฟูและเบา", "แห้งและแข็ง", "กรอบมาก", "เหนียวมาก"], "fluffy ใช้บอกว่าเนื้อฟูและเบา"),
      vocabPair("B1", "“Which tea would go with the macarons?” What is the customer asking?", "“Does this drink go with the pancakes?” What does “go with” mean?", ["เข้ากันเมื่อกินหรือดื่มคู่กัน", "ต้องสั่งก่อนอย่างอื่น", "ส่งคืนร้าน", "นำกลับบ้าน"], "go with ใช้ถามว่าสองอย่างเข้ากันหรือเหมาะจะเสิร์ฟคู่กันไหม"),
      dialoguePair("B1", ["Do you have any seasonal desserts today?", "Yes. Today we’re serving a Berry Macaron Tower.", "We serve breakfast until eleven.", "I’ll bring your bill.", "Would you like a table for two?"], ["What dessert features fresh berries this season?", "Our seasonal Berry Macaron Tower comes with fresh berries.", "The tea is served hot.", "Our table is by the window.", "We have a meeting this morning."], "แนะนำเมนูประจำฤดูกาลที่ตอบคำถามของลูกค้าโดยตรง"),
      dialoguePair("B1", ["What are the macarons made of?", "They’re made of almond flour, egg whites and sugar.", "They’ll be ready in ten minutes.", "They’re in the display case.", "They go well with tea."], ["What comes with the pancakes?", "They’re served with butter and maple syrup.", "They’re ready before your meeting.", "They’re very popular.", "They’re served until eleven."], "ระบุส่วนประกอบหรือสิ่งที่เสิร์ฟคู่กันตามที่ลูกค้าถาม"),
      dialoguePair("B1", ["Which drink would you suggest with the macarons?", "I’d suggest Earl Grey tea. It goes well with the berries.", "Our pancakes are fluffy.", "The berries are in season.", "The macarons take ten minutes."], ["Would Earl Grey tea go with the Berry Macaron Tower?", "Yes, its light flavor pairs well with the berries.", "Yes, the macarons contain egg whites.", "No, we stop serving breakfast at eleven.", "The tower has pink and yellow macarons."], "แนะนำเครื่องดื่มและบอกเหตุผลว่ารสชาติเข้ากับของหวานอย่างไร"),
    ]),
  },
  r5: {
    slug: "route-66", title: "รับออเดอร์และรับมือคำขอในร้านไดเนอร์", color: "from-sky-100",
    goals: [
      { title: "อธิบายสิ่งที่มาพร้อมเมนู", sample: "It comes with a grilled patty and melted cheese." },
      { title: "ยืนยันออเดอร์ที่ปรับได้", sample: "Absolutely. One cheeseburger with no lettuce." },
      { title: "ขอโทษและเสนอวิธีแก้", sample: "I’m sorry about that. I’ll make you a fresh batch." },
    ],
    words: ["starving", "absolutely", "comes with", "patty", "hold the lettuce", "not a fan", "in a bit of a hurry", "side", "apology", "noon", "go easy on", "cut down", "much appreciated", "bun", "cheese", "lettuce", "tomato", "salt", "grill", "fry"],
    questions: makeLessonForms("r5", [
      vocabPair("B1", "“What comes with the burger?” What is the customer asking about?", "The meal “comes with fries.” What does this tell you?", ["สิ่งที่รวมมากับเมนู", "เวลาเปิดร้าน", "วิธีชำระเงิน", "ส่วนลดครั้งถัดไป"], "comes with หมายถึงมาพร้อมกับหรือรวมมาในเมนู"),
      vocabPair("B2", "“Could you hold the lettuce?” What does the customer mean?", "“One cheeseburger, but hold the lettuce, please.” What should the server do?", ["ไม่ใส่ผักกาดหอม", "เพิ่มผักกาดหอม", "เปลี่ยนชนิดผัก", "นำผักกาดหอมมาให้ก่อน"], "hold the lettuce เป็นวิธีสั่งว่าไม่ใส่ผักกาดหอม"),
      vocabPair("B2", "“Could you go easy on the salt?” What does the customer want?", "“Please go easy on the salt in my fries.” What should you do?", ["ใส่เกลือให้น้อยลง", "เติมเกลือให้มากขึ้น", "เพิ่มน้ำตาล", "ทอดให้นานขึ้น"], "go easy on ใช้ขอให้ลดปริมาณ ไม่ได้แปลว่าต้องงดทั้งหมด"),
      dialoguePair("B1", ["What exactly comes with the cheeseburger?", "It comes with a grilled patty, melted cheese, lettuce and tomato on a bun.", "It will take about ten minutes.", "The fries were cold last time.", "Of course. I’ll make it less salty."], ["Does the Classic Cheeseburger come with cheese and tomato?", "Yes, it includes melted cheese and tomato.", "Yes, it’s almost noon.", "No, we only serve pasta.", "I’ll bring the bill now."], "ตอบให้ชัดว่าเมนูมีส่วนประกอบอะไรบ้าง"),
      dialoguePair("B1", ["One cheeseburger with no lettuce, please.", "Absolutely. One cheeseburger without lettuce.", "One cheeseburger with extra lettuce.", "One side of fries without cheese.", "One cheeseburger, no tomato."], ["Could you go easy on the salt in my fries?", "Of course. I’ll use less salt on your fries.", "I’ll use extra salt.", "I’ll add more lettuce.", "I’ll bring a cheeseburger instead."], "ยืนยันเมนูและปรับส่วนประกอบตามคำขอ ไม่สลับออเดอร์"),
      dialoguePair("B1", ["The fries were cold last time.", "I’m sorry about that. I’ll make you a fresh batch.", "That wasn’t my shift.", "They’re supposed to be cold.", "Would you like extra salt?"], ["Excuse me, I asked for no lettuce, but it’s on my burger.", "I’m sorry for the mistake. I’ll replace it with a burger without lettuce.", "Please remove it yourself.", "You should keep it on.", "I’ll bring another side of fries."], "รับฟัง ขอโทษ และเสนอวิธีแก้ที่ตรงกับปัญหา"),
    ]),
  },
};

export const restaurantLessons = restaurants.flatMap((restaurant, index) => {
  const lesson = material[restaurant.id as LessonKey];
  if (!lesson) return [];
  const words = (vocabulary as VocabEntry[]).filter(word =>
    word.level === restaurant.id && (!lesson.words || lesson.words.includes(word.word)));
  return [{
    ...restaurant, ...lesson, number: index + 1,
    vocabulary: [...words, ...(lesson.extra ?? [])],
    cover: restaurant.id === "r2" ? "/assets/food/select-italian.webp" : restaurant.image,
  }];
});

export type RestaurantLesson = (typeof restaurantLessons)[number];
