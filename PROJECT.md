# Restaurant Conversation Game — Project Overview

A browser game for practicing **English restaurant conversation**. The player is a chef who greets a customer, picks polite (or rude) replies in a visual-novel style dialogue, then picks the steps to make the ordered dish while the kitchen animates each one. Politeness raises the customer's mood, and mood decides the star rating.

Around the game sit the learning tools from the advisor's feedback: lessons (vocabulary with Thai meanings and CEFR levels, grammar points), practice games, a pre-test and post-test, a learner dashboard, a ranking, Google sign-in, a teacher room and an admin back office (separate roles), a virtual pet the learner looks after and dresses up, and two AI helpers on the practice page: a speaking coach that listens to a recorded reply and a grammar checker for the learner's own sentences (Google Gemini, behind server routes with a shared usage limit).

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js **16.5.2** (App Router). Per `AGENTS.md`, read `node_modules/next/dist/docs/` before changing Next-specific code, since this version has breaking changes |
| UI | React 19.2, Tailwind CSS v4 (`@import "tailwindcss"` + `@theme` in `app/globals.css`) |
| Animation | framer-motion |
| Icons | lucide-react |
| State | zustand (one store persisted to `localStorage`, one in-memory gameplay store) |
| Accounts & data | Supabase (`@supabase/ssr`): Google sign-in, Postgres with row-level security, `supabase/schema.sql`. Optional: without `.env.local` the game runs in guest mode |
| Speech | Web Speech API: speech synthesis reads lines aloud; speech recognition (Chrome/Edge) turns spoken replies into text in levels 2–5 |
| AI | Google Gemini (`gemini-flash-lite-latest`) from two server routes: `/api/analyze-voice` (speaking coach, 10 s WAV clips, only after the learner ticks the consent box) and `/api/check-grammar`. Both spend a quota counted in Supabase (`lib/aiQuota.ts`, `supabase/ai_quota.sql`) |
| Images | `sharp` on the server composes dressed-up pets in `/api/pet-look` |
| Fonts | Google only: Inter, Noto Sans Thai, Mitr (Thai headings), Playfair Display, Luckiest Guy. (The personal-use-only Roasted Ketchup and Avermont House were never used on screen and have been removed.) |
| Tooling script | `remove_bg.js` turns `avatar*.jpg` into transparent `avatar*.png`. Its package is not a dependency (it pulls in old, vulnerable libraries): `npm install --no-save @imgly/background-removal-node` before running it |

**Asset loading.** The game only references WebP images (`scripts/optimize_assets.mjs` makes them from the PNG/JPG originals, shrinking icons to 256px, level covers to 900px and avatars to 768px: 44MB → 4.3MB). `lib/preload.ts` lists each level's pictures from the data (`levelAssets`), and the play screen shows a loading bar until they're in (15s cap). The title screen prefetches the avatars, covers and level 1, and the select screen prefetches every unlocked level, at low priority, so levels usually open at once. `next.config.ts` lets browsers cache `/assets` for a day (Next serves `public/` with `max-age=0` otherwise). New images must be referenced as `.webp` after running the optimizer, and pictures named only in code (not data) belong in `EVERY_LEVEL` in `lib/preload.ts`.

**Data.** Built-in content is static JSON in `data/`. Server code is limited to the Google sign-in callback (`app/auth/callback/route.ts`) and four API routes (`analyze-voice`, `check-grammar`, `pet-look`, `records`); everything else talks to Supabase from the browser, and the rules in `supabase/schema.sql` decide what each account may read or write (a learner: their own rows; a teacher, `profiles.role = 'teacher'`: the learners of their `managed_classroom`; an admin, `profiles.role = 'admin'`: everyone's, plus the `content` table and role changes). Every result is also kept in the persisted store, so guests get a dashboard too, and on sign-in the device's progress is replaced by the account's.

**Tests.** There is no app test suite. What exists: `node --test scripts/test-voice-retry.mjs` (voice route: retry on 503, cancelling, the request budget), `supabase/tests/staff_roles.sql` (row-level security for the three roles; run against a disposable database, it rolls back), and `npm run validate-pet-dress-up` / `validate-new-wardrobe` for the pet art.

## Running

```bash
npm install      # required first; "next: command not found" means this was skipped
npm run dev      # http://localhost:3000
npm run build && npm start
npm run lint
npm run vocab-report   # CEFR profile of every level's dialogue (needs the vocabulary Excel file, see below)
npm run build-pet-web-assets   # after any build-pet-* script: WebP copies of the pet pictures + catalog.json paths
node --test scripts/test-voice-retry.mjs   # voice route tests
vercel deploy --prod   # publish (see Deployment)
node remove_bg.js   # optional: regenerate transparent avatar PNGs (install its package first, see Tech stack)
npm run art         # cut art/generated sheets into public/assets/food, then make WebP copies
npm run optimize-assets   # re-encode every referenced image as WebP and point the code at it
```

Accounts need a Supabase project: follow `docs/SUPABASE_SETUP.md` (Thai), then copy `.env.example` to `.env.local`.

### Environment variables

| Name | Where it's read | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | Supabase project. Without them the game runs in guest mode |
| `GEMINI_API_KEY` | server only | Speaking coach and grammar check. Never prefix with `NEXT_PUBLIC_` |
| `AI_VOICE_ENABLED` | server | `true` turns the speaking coach on in production (local dev defaults to on when there is a key) |
| `AI_QUOTA_SECRET` | server only | Lets the server spend the shared AI quota and save results (`/api/records`). The database stores only its SHA-256 hash (`private.ai_quota_key`). Without it each server instance keeps its own AI counter, and signed-in results are kept on the device only |
| `NEXT_PUBLIC_TESTER_EMAILS` | browser | Comma-separated accounts that skip unlocks (all lessons, post-test, every pet and item). Screen-only; it grants no data access |

The same values are set in the Vercel project (Production and Preview).

The vocabulary bank `คลังคำศัพท์_ทั้งหมด_ง่าย-ปานกลาง-ยาก.xlsx` (Oxford 3000/5000 + Cambridge B1 Preliminary, 5,831 words) is kept in the project folder but git-ignored, because the word lists belong to their publishers and the repository is public. `npm run vocab-report` reads it directly; `-- --update-vocab` also refreshes the CEFR level, part of speech and example in `data/vocab.json`.

## Directory layout

```
app/
  layout.tsx          Root layout, font variables, metadata
  globals.css         Tailwind v4 import, font theme tokens
  page.tsx            Title screen (tap → /login, /profile or /menu)
  login/page.tsx      Google sign-in, or play as a guest
  auth/callback/route.ts  Swaps Google's one-time code for a session cookie
  profile/page.tsx    Chef ID card: name, class, tap photo to cycle avatar, "APPROVED" stamp → /menu
  menu/page.tsx       Main menu: play, lessons, practice, pre/post-test, progress, ranking, teacher
  select/page.tsx     Level select grid: 5 restaurants, lock state, answer mode, CEFR band, best stars
  play/[id]/page.tsx  Main game: dialogue → cooking → result phases; saves the attempt; locked levels refuse to open
  play/[id]/DialogueScene.tsx  Immersive conversation screen (see below), incl. the speaking panel
  play/[id]/Dish.tsx  Plate stacking + finished-dish picture
  learn/page.tsx      Lessons: each restaurant's grammar points and vocabulary (Thai, CEFR, audio, pictures)
  practice/page.tsx   Practice rounds of 10: word meaning, picture match, listening, best reply, grammar
  test/[form]/page.tsx  Pre-test / post-test (20 questions, one try each), results and answer review
  dashboard/page.tsx  The learner's progress (components/ProgressView.tsx)
  ranking/page.tsx    Leaderboard, all or own class (signed-in only)
  learn/[slug]/       One restaurant's lesson page (data/restaurant-lessons.ts, data/sakura-lesson.ts)
  practice/VoiceCoach.tsx  AI speaking coach on the practice page
  pet/                Virtual pet: care, wardrobe, shop (PetCare, PetRestPose)
  admin/              Staff portal (StaffPortal.tsx): admin tabs Accounts, Questions, Conversations; teacher tabs Overview, Students
  teacher/page.tsx    The teacher's view of StaffPortal
  api/analyze-voice/  Speaking coach → Gemini (consent, WAV checks, retry, quota)
  api/check-grammar/  Grammar check → Gemini (quota, reply validation)
  api/pet-look/       Composes a dressed-up pet picture with sharp
components/           AppShell (page frame), QuizRunner, ProgressView, Leaderboard, Bars, IngredientPicture,
                      PetCompanion / PetLook (pet), GameMusic (background jazz), PlayerChip, RestaurantLesson*
lib/
  store.ts            useGameStore (persisted as "restaurant-game-storage"): profile, progress, records, owner
  gameplayStore.ts    useGameplayStore (not persisted): phase, dialogue node, mood, recipe, plate contents, replies
  types.ts            Shared shapes: dialogue, records, questions, vocabulary, Supabase rows
  supabase.ts / auth.tsx  Supabase browser client; AuthProvider (session, profile, sign-in/out, account sync)
  records.ts          Save attempts/practice/tests locally and send them to /api/records
  scoring.ts          Stars and points rules; replays a level, grades practice and tests (server and browser)
  contentData.ts      Built-in content + teacher edits, without React (usable on the server)
  serverSupabase.ts   Supabase client from a request's cookies (server)
  content.ts          Built-in conversations and questions with the teacher's edits laid over them
  speech.ts / tts.ts  Speech recognition + reply matching; reading aloud
  quiz.ts             Practice question generation, choice shuffling, per-skill scoring
  dialogueCheck.ts    Validation for edited conversations (used by the teacher's editor)
  admin.ts / ranking.ts  Teacher data loading and edits, account roles; leaderboard call
  aiQuota.ts          Shared AI usage limit (server)
  speakingPractice.ts / voiceClip.ts / voiceAnalysisStream.ts  Speaking coach prompts, recording, streamed results
  grammarCheck.ts     Calls /api/check-grammar
  virtualPet*.ts / petCloud.ts / tailoredOutfits.json  Pet catalog, outfit rules, store, Supabase sync
  testerAccess.ts     NEXT_PUBLIC_TESTER_EMAILS
  kitchenId.ts / profilePhoto.ts  Kitchen ID card checks; profile photo kept on the device
  useKitchenMusic.ts / audioPreferences.ts  Per-restaurant kitchen music (credits: docs/MUSIC_CREDITS.md)
data/
  restaurants.json    Level metadata (id, name, cuisine, difficulty, cover image, customers, answerMode, cefr, grammar)
  dialogues.json      Dialogue trees keyed by tree id → node id
  recipes.json        Recipe id → target dish name + correct ingredient order
  ingredients.json    Ingredients (sprite cell + plate layout) and the Roll / Cut tool steps
  assembly.json       How layers combine on the plate: merged images, Roll and Cut results
  vocab.json          The game's word list: Thai meaning, CEFR, part of speech, example, picture
  grammar.json        Grammar points: Thai explanation, patterns, examples, levels
  questions.json      Pre-test and post-test (20 each, parallel) and grammar practice questions
supabase/schema.sql   Tables, row-level security, roles, sign-up trigger, leaderboard, AI quota (full setup)
supabase/staff_roles.sql, pet_progress.sql, ai_quota.sql  Upgrades for an existing database
supabase/tests/       Row-level security test for the staff roles
docs/SUPABASE_SETUP.md  Step-by-step Supabase + Google sign-in setup (Thai)
public/
  assets/             Backgrounds, avatars, customer photos, food covers, sushi sprite sheets (sushi/1–8.png)
  assets/virtual-pet/  Pet catalog.json and WebP pictures (PNG masters are git-ignored)
images_sushi/         Source AI-generated sprite images (not referenced by code)
0905.mov, Presentation_Script.docx   Demo video and presentation script
```

## Deployment

The site runs on Vercel: https://restaurant-conversation-game.vercel.app. Deploy from this folder with `vercel deploy --prod` (the project is linked in `.vercel/`; Git auto-deploys are disconnected, so pushing to GitHub doesn't publish). What gets uploaded is set by `.vercelignore`: PNG/JPG/MOV files, art sources, docs, scripts and unused pet folders stay local, which keeps the upload around 60 MB (the Hobby plan's CLI limit is 100 MB). `next.config.ts` narrows the files traced into `/api/pet-look` so that function stays far under Vercel's 250 MB limit.

Supabase → Authentication → URL Configuration must list the site: Site URL `https://restaurant-conversation-game.vercel.app`, Redirect URLs `https://restaurant-conversation-game.vercel.app/**` (and `http://localhost:3000/**` for local sign-in). Otherwise Google sign-in returns to localhost.

**Pet pictures.** The game loads only WebP. `scripts/build_pet_web_assets.mjs` converts the 90 run-time PNGs (looks and portraits, 106 MB) to WebP (about 10 MB) and points `catalog.json` at them. The PNG masters (about 1 GB) are git-ignored and stay on the authoring machine.

## Staff roles

`profiles.role` is `student`, `teacher` or `admin`. Admins assign roles and each teacher's `managed_classroom` in `/admin` → Accounts; a trigger stops anyone else from changing a role, a managed classroom or an account's email. Teachers open `/teacher` (overview and per-learner results for their classroom only, via `private.teaching_roster()`); admins open `/admin` (accounts, questions, conversations). Staff can sign in with Google or with email and password (Supabase's Email provider is on). Existing databases get the change from `supabase/staff_roles.sql`.

## Virtual pet

`/pet`: three pets (`peach-star-pig`, `moonwhisker-cat`, `skyflare-dragon`), five growth levels by XP. Care actions (feed, play, groom, rest, a star mini-game) earn XP and coins; coins buy pets and wardrobe items (90 items in six slots: top, bottom, shoes, hat, glasses, bag). A full matching set shows a tailored picture; other combinations are composed by `/api/pet-look`. The catalog is `public/assets/virtual-pet/catalog.json`; state is `lib/virtualPetStore.ts` (persisted), synced for signed-in learners to Supabase `pet_progress` (`lib/petCloud.ts`, own row only). A small companion follows the learner around the game (`components/PetCompanion.tsx`).

## AI helpers and their limits

- **Speaking coach** (`app/practice/VoiceCoach.tsx`): 15 prompts from the restaurant scenes (`lib/speakingPractice.ts`), repeat or role-play. The learner records up to 10 s, ticks the consent box, and the clip goes to Gemini, which returns what it heard, whether the goal was met (role-play), and tips in Thai. Clips aren't stored or scored. A 503 from Gemini is retried once automatically, and the learner can resend the same clip.
- **Grammar check** (practice page): one sentence up to 300 characters; the reply is shape-checked and trimmed before it reaches the page.
- **Usage limit** (`lib/aiQuota.ts`, `supabase/ai_quota.sql`): counted in Supabase so every server instance shares it. Per learner per minute (voice 6, grammar 10), per game per minute (40, 60) and per day (1,500, 3,000; days in Bangkok time). Signed-in learners are counted by account, guests by a hash of their address. Only the server can spend quota (`AI_QUOTA_SECRET`). If the database can't be reached, a per-instance counter (30 per minute) takes over.

## Screen flow

```
/  (title) ──tap──▶ /login ──Google or guest──▶ /profile (first time) ──▶ /menu
                                                                          │
     /select ──unlocked card──▶ /play/[id] ──CONTINUE──▶ /select          ├─ /learn, /practice
     /test/pre (first), /test/post (after all 5 levels)                   ├─ /dashboard, /ranking
                                                                          ├─ /pet
                                                                          ├─ /teacher (teachers)
                                                                          └─ /admin (admins)
```

## Gameplay model

### Persistent progress (`lib/store.ts`)
- `profile`: `{ name, avatar: { face, hair, outfit }, classroom }`. Only `face` is used (it holds an avatar image path).
- `progress[rId]`: `{ unlocked, score, stars }`. `r1` starts unlocked.
- `completeLevel(id, stars, score)` keeps the best stars and score and unlocks the next level in `restaurants.json` order. It is called when the result screen appears, only when stars > 0. `/play/[id]` shows a locked screen for levels that aren't unlocked.
- `records`: the last 100 level attempts (every guest's replies, how each was given, and what was heard), practice rounds and tests. `ownerId` is the Supabase user they belong to (null for guest play).
- **Points:** a level attempt scores 100 per star + 10 per polite reply + 5 per reply said or typed without the hint; a practice round 10 per right answer. The ranking orders by stars (best per level), then best level scores + practice points.
- **Scored on the server:** for a signed-in learner the browser sends only what they did: each guest's replies (with how they answered) and the plate served; the practice round's seed, levels and chosen answers; the test's chosen answers. `/api/records` replays the conversation against the dialogue tree (with the teacher's edits) to get the mood, checks the plate against the recipe, rebuilds the practice round from its seed and grades the answers (`lib/scoring.ts`), then saves through `record_level_attempt` / `record_practice` / `record_test` (`supabase/server_scoring.sql`), which accept only the server secret and limit how many results a learner saves per minute. Browsers have no insert policy on the result tables. A result that doesn't match the game (a reply that isn't in the conversation, a skipped line, the wrong number of guests) is refused with 422. Tests: `node --test scripts/test-scoring.mjs`.

### Round state (`lib/gameplayStore.ts`)
A level serves its customers one at a time: `dialogue` → `cooking` → `serving` (that guest's stars) → next guest … → `result` (every ticket plus the level's stars, the rounded average). Each guest starts with mood 50. `restaurants.json` lists `customers` (r1: Daniel, Emma, Mrs. Sato), each with its own `dialogue` tree id in `dialogues.json`; levels that still have a single `customer` use the restaurant id as the tree.

1. **Dialogue:** start at node `start`. Each choice has `next` and `moodChange`. Mood starts at 50 and changes by `moodChange × 25`, clamped to 0–100. A node whose choice list is empty and has `action: "start_cooking"` + `recipeId` shows a "Go to Kitchen" button.
2. **Cooking:** the screen is split like a sushi bar: the dining room across the counter on top (the customer sits behind the counter edge and reacts to each step with a short English line and a face), and the top-down prep counter below (you are the chef, so no chef sprite is shown). The order ticket lists `recipe.correctSequence` and marks each slot green (right), red (wrong) or empty, plus any extra items in red. Clicking ingredient bins stacks them on the plate (`assembledIngredients`). Tool steps (Knead, Stretch, Roll, Boil, Bake, Grill, Cut…) sit in the same sequence. There are no mini-games: when a tool step or an ingredient with prep work is picked, the kitchen does it by itself as a short animation in a small card beside the plate (`app/play/[id]/StepAnimation.tsx`, about 1–3 s, tap the card to skip; other bins wait until it finishes), then the result goes on the plate. Animations are configured in `assembly.json`: `actions.<id>.anim` for steps, `prep.<id>.anim` for ingredients, and `anims` to pick a different one by what is on top of the plate. The nine kinds, drawn on a 100×75-unit stage from a single progress value:
   - **cook** (Boil, Bake, Flip, Grill, Fry): the food sits in a pot / oven / pan / grill / fryer and goes from pale/raw to cooked with steam; `sides: 2` flips it halfway. Its `hint` ("Juicy and brown!") pops up at the end.
   - **swipe** (Cut, slice fish/avocado/cucumber/tomato): the knife runs along each cut line in turn.
   - **spread** (rice on nori, sauce on dough, peel potato, season patty, parmesan, salt): the ingredient's tool zig-zags over the area, revealing the sauce/rice/seasoning behind it.
   - **scatter** (mozzarella, mushrooms, basil, berries): pieces drop onto their spots one by one.
   - **measure** (wasabi, roe, sauces, fish sauce, lime, palm sugar, batter, syrup): the bottle or spoon tips and pours; `look: "press"` shows hands shaping the rice instead.
   - **stir** (Knead, Toss pasta, Mix som tam, wrap the gunkan nori): a spoon or hand goes round the food.
   - **roll**: the bamboo mat rolls the sheet into a roll. **stretch**: a rolling pin spreads the dough out. **pound**: the pestle crushes each chunk in the mortar.

   Each finishes with a short label (`done`, e.g. "Golden!").

   **Sound effects** (`lib/sfx.ts`) are synthesised with the Web Audio API, so there are no audio files: each animation has an ongoing sound (bubbling pot, oven rumble, sizzling pan/grill, fryer, pouring, shaking, brushing, the mat rolling) and beats synced to it (a chop per knife cut, a thud per pestle hit, a pop per topping, a whoosh on a flip), ending with a bell. Placing a step pops (or buzzes when the order didn't ask for it there), and serving plays a happy jingle or a sad one. The speaker button in the kitchen's top bar mutes them; the choice is kept in `localStorage` (`sfx-muted`). A step that wouldn't change the food skips its animation. The name of each added item floats up over the plate. Undo removes the last step, Trash clears the plate. When the plate matches the recipe it is served as `recipe.final` (2 nigiri, 2 gunkan or 6 roll pieces) by `app/play/[id]/Dish.tsx`, and the result card shows the same dish.
3. **Result (`handleServe` → `serveFood`):** the plate must match `correctSequence` exactly (order and count). A correct dish gives 3★ if mood ≥ `MOOD_HAPPY` (75), 2★ if ≥ `MOOD_OK` (40), otherwise 1★. A wrong dish gives 0★ ("OH NO!"). The same two constants drive the customer's face and mood-bar colours.

### Data formats

```jsonc
// dialogues.json
{ "r1": { "start": {
    "text": "Customer line",
    "customerImage": "/path.jpg" | "bg-[url('/sprite.png')] bg-[length:X_Y] bg-[position:X_Y]",
    "choices": [ { "text": "Player reply", "next": "nodeId", "moodChange": 1,
                   "tip": "Grade 10 language tip shown after the player picks this reply" } ],
    "vocab": [ { "word": "familiar with", "meaning": "..." } ],   // must appear in "text"; becomes tappable
    "action": "start_cooking", "recipeId": "salmon_nigiri"   // terminal nodes only
} } }

// restaurants.json (per level)
{ "customers": [ { "name": "Daniel", "spriteColumn": 2, "gender": "male", "dialogue": "r1" }, … ] }   // column in sushi/4.png: 0 chef, 1 woman, 2 man, 3 grandma; gender picks the voice

// recipes.json  (final = how the finished dish is served: a sprite cell or an image, and how many pieces)
{ "salmon_nigiri": { "targetDishName": "Salmon Nigiri", "correctSequence": ["rice","wasabi","salmon"], "final": { "sprite": [0,3], "count": 2 } },
  "veggie_roll": { "correctSequence": ["nori_flat","rice_sheet","avocado","cucumber","roll","cut"], "final": { "sprite": [2,3], "count": 6 } } }

// assembly.json
// merges: two layers on top of each other become one picture (nori + rice sheet -> rice_on_nori, rice + nori_wrap -> gunkan_rice, + ikura -> gunkan_ikura)
// actions: a step with a "base" turns the base and what's on it into one dish, chosen by the first listed filling present
//          (roll: rice_on_nori -> roll_salmon / roll_veg; bake: pizza_sauced -> pizza_margherita / pizza_funghi, with an oven glow);
//          knead: dough -> dough_kneaded; stretch: dough_kneaded -> dough_flat; boil: spaghetti (dry) -> pasta_cooked;
//          toss_pasta: pasta_sauced -> pasta_tossed; season: patty_raw -> patty_seasoned; grill: (seasoned) patty -> patty;
//          peel: potato -> potato_peeled; cut: potato_peeled -> potato_sticks; fry: potato_sticks -> fries;
//          som tam: chili + chili merge into chili_2 / chili_3; pound: garlic + chilies -> paste_1..3 (redder with more chilies);
//          toss (Mix): any paste + toppings -> som_tam_poo / som_tam_thai / som_tam_thai_no_peanuts ("base" may list several ids)
//          a step with a "map" turns the top layer into its result (cut: rolls -> 6 pieces, pizzas -> sliced, with a knife chop)

// restaurants.json: "kitchen" picks the ingredient set, "scene" the pictures
{ "kitchen": "italian", "scene": { "dining": "…/dining.svg", "counter": "…/counter.svg", "mat": { "image", "size", "position" }, "plate": { … } } }

// ingredients.json
[ { "id": "rice", "name": "Sushi Rice", "icon": "<tailwind sprite classes for the bin>",
    "sprite": [0,0],                       // [col,row] in sushi/1.png (4x4)
    "plate": { "size": 36, "x": 0, "y": 4, "lift": 5 } } ]
// plate values are % of the plate area. Layers stack in the order they're added (last on top) and each
// rises by the "lift" of the layers below. "base": true wraps around earlier layers (gunkan nori);
// "side": true places a garnish beside the dish (ginger, soy sauce).
```

Sprites are cut from sheets with Tailwind arbitrary `bg-[length:…] bg-[position:…]` classes. When `customerImage` uses the `bg-` form, `play/[id]/page.tsx` regex-parses it into inline styles.

```jsonc
// restaurants.json (learning fields per level)
{ "answerMode": "speak", "cefr": "A2-B1", "grammar": ["recommend", "taste-adjectives"] }

// vocab.json: every highlighted word plus food and cooking words (cefr/pos/example filled by `npm run vocab-report -- --update-vocab`)
{ "word": "allergic", "th": "แพ้ (อาหาร/สิ่งของ)", "meaning": "having a bad reaction…", "level": "r3", "topic": "phrase",
  "cefr": null, "example": "Hi! Before I order…", "ingredient": "peanuts" }   // cefr null = not in the bank (topic word)

// grammar.json
{ "id": "polite-requests", "title": "Could you…? / Would it be possible…?", "th": "การขอร้องอย่างสุภาพ", "cefr": "A2",
  "levels": ["r2", "r4", "r5"], "explain": "(Thai)", "patterns": ["Could you + verb?"], "examples": ["Could you hold the lettuce?"] }

// questions.json (choices are shuffled when shown; `answer` is the index of the right one as written)
{ "id": "pre-l2", "form": "pre" | "post" | "practice", "skill": "vocab" | "listening" | "conversation" | "grammar",
  "cefr": "A2", "prompt": "Listen. What does the customer NOT want?", "audio": "I'd like the pizza, but no mushrooms, please.",
  "ingredient": "lime", "choices": ["mushrooms", "pizza", "cheese", "tomato sauce"], "answer": 0, "explain": "(Thai)", "grammar": "would-like" }
```

Teacher edits live in Supabase `content` (kind `dialogue` keyed by tree id, kind `question` keyed by question id; `deleted: true` hides a built-in question) and are merged over these files by `lib/content.ts`.

### Conversation screen (`DialogueScene.tsx`)
Built for grade 10 English learners:
- **Live expressions:** the customer's face (happy / neutral / upset rows of `sushi/4.png`) follows mood. The chef smiles after a polite reply.
- **Reactions:** a happy or angry bubble (`sushi/7.png`), a floating "+25 ♥" / "−50 ♥", and a hop or head-shake.
- **Typewriter text:** click, Enter or Space skips it. Replies appear only after the line finishes.
- **Voice:** the Web Speech API reads each customer line and the player's reply at a slightly slower rate. There's a "Listen" replay button and a mute toggle.
- **Vocabulary:** `vocab` words are highlighted. Tapping one shows a learner-friendly definition, plus the Thai meaning, CEFR level, part of speech, a listen button and the ingredient picture from `data/vocab.json`.
- **Language tip:** after each reply, a Polite / Okay / Could be better card explains why, using the choice's `tip`. Then the player presses Continue.
- **Shuffled replies:** choices are shuffled per node (deterministically), so the polite answer isn't always first. Keys 1–9 pick a reply.
- **Answer mode** (`restaurants.json` `answerMode`): level 1 is `choose` (tap a reply). Levels 2–5 are `speak`: the replies are hidden and the learner says the reply (microphone, Chrome/Edge) or types it; `lib/speech.ts` picks the closest reply by word overlap (contractions expanded) and shows how much of it matched. Too far from every reply, or too close to two, asks them to try again. "ดูตัวเลือกคำตอบ" reveals the replies as a hint. Each reply is saved with how it was given (`choose` / `speak` / `type`), whether the hint was open, and what was heard.
- **Sound effects:** a chime for a polite reply, a buzz for a rude one, a pop for an okay one, a blip when the microphone starts. The speaker button in the top bar mutes them.
- **Conversation log:** a side drawer shows the full transcript.
- **Ambience:** flickering lantern glow, a vignette and idle "breathing" on the characters.

### Content status

| Level | Restaurant | Guests | Dishes | Animated steps | Art |
|---|---|---|---|---|---|
| r1 | Sakura Sushi (Japanese) | Daniel, Emma, Mrs. Sato | nigiri ×3, ikura gunkan, salmon roll, avocado-cucumber roll | Shape rice, wasabi, slice fish/avocado/cucumber, wrap nori, spoon roe, spread rice, Roll, Cut | Real sprite sheets |
| r2 | Bella Trattoria (Italian) | Sofia, Nonna Lucia | Margherita, Mushroom Pizza, 2 spaghetti | Knead, Stretch, spread sauce, place toppings, Bake, Cut; Boil, ladle sauce, Toss, grate parmesan | Generated art (v1) |
| r3 | Spicy Market (Thai som tam shop) | Mr. Somchai, Mai | Som Tam Poo (3 chilies, salted crab), Som Tam Thai no peanuts (1 chili) | Pound, halve tomatoes, fish sauce, lime, palm sugar, Mix | Generated art (v1) |
| r4 | Lumière Café (Dessert) | Mrs. Dubois, Chloe | Berry Macaron Tower, Strawberry / Blueberry Pancakes | Pour batter, Flip (two sides, ×2), syrup, place berries | Generated art (v1) |
| r5 | Route 66 (American Diner) | Jess, Hank | Cheeseburger (± lettuce), French Fries (± salt) | Season, Grill (two sides), slice tomato; Peel, Cut, Fry, Salt | Generated art (v1) |

All five levels are playable end to end.

**Difficulty design (advisor feedback).** Level 1 keeps the original format (two replies per line, tap to answer). Level 2 adds speaking. Levels 3–5 have longer conversations with three replies per line (polite / okay / rude), harder situations (allergies, special requests, complaints, time pressure), and vocabulary aimed at the CEFR band in `restaurants.json` `cefr`: A1–A2, A2, A2–B1, B1, B1–B2 (grade 10 sits between the A2 and B1 targets for M.3 and M.6). Each level lists its `grammar` focus from `data/grammar.json`, shown in the lessons. Run `npm run vocab-report` after editing a dialogue to see its CEFR profile.

**Tests.** `data/questions.json` holds two parallel 20-question forms (`pre`, `post`): 6 vocabulary, 4 listening (read aloud by speech synthesis), 5 conversation and 5 grammar questions each, spread A1–B2 in the same pattern, so their scores compare. The pre-test is offered first; the post-test opens after every level has a star. Each can be taken once (a teacher can delete a result to allow a retake). Practice questions are generated from `vocab.json` and the dialogues, plus the grammar questions with `form: "practice"`.

Ingredients carry a `kitchen` (`sushi`, `italian`, `thai`, `cafe` or `diner`) and each restaurant shows only its own, plus shared tools (Cut). Sushi: rice, salmon, tuna, nori_flat, avocado, cucumber, ikura, wasabi, ginger, soy_sauce, nori_wrap, rice_sheet + Roll. Italian: dough, tomato_sauce, mozzarella, basil, mushroom, spaghetti, parmesan + Knead, Stretch, Boil, Bake, Toss. Diner tools: Season, Grill, Fry, Peel.

**r2–r5 art (v1)** comes from the sprite and background sheets in `art/generated/<kitchen>/` (`sprites-v1.png` plus a manifest, `backgrounds-v1.png` with the counter on top and the dining room below). `node scripts/extract_art.mjs` cuts them into `public/assets/food/<kitchen>/*.png` (and `counter.jpg` / `dining.jpg`): it drops near-invisible noise and fragments from neighbouring cells, then fits each sprite into the spot its mockup used (`art/mockup-refs/`, rendered from the SVGs), so plate layers still stack in the right place. The counter props in the generated backgrounds (macarons, papayas, rolling pin, grill tray) were drawn much larger than the food, so `COUNTER_PLAIN` keeps only the plain surface above them (mirrored downwards for the straight-plank counters so phones still get a sharp image). In the kitchen the counter picture covers only the area above the ingredient bar. Per-sprite sizing rules (`FIT`) live at the top of the script; re-run it after changing them or regenerating a sheet. **One mockup remains:** the Thai `plate.svg` (the clay mortar everything is pounded in), because the generated "plate" was a saucer. The old SVG mockups and `scripts/italian_mockups.py` / `scripts/more_mockups.py` are kept as the layout reference. Characters still come from the sushi sheet `sushi/4.png` for every level.

## Known issues / bugs

1. **Sushi recipes follow the sprite sheet.** Only dishes buildable from `sushi/1.png` and `sushi/steps/` exist. Ebi and tamago were removed because there is no art for them.
2. **Shared characters.** Every level uses the same chef and the 3 customers from `sushi/4.png`. Node-level `customerImage` is unused (removed from r2–r5).
3. **Tailwind classes stored in JSON.** Sprite classes in `data/*.json` only work if Tailwind v4's source detection scans those files. If sprites go missing after a build, add `@source "../data";` to `globals.css`.
4. `restaurants.json` objects don't share a typed interface with the code (the shapes in `lib/types.ts` cover dialogues, records and questions).
5. `restaurants.json` `themeColors` are defined but never used.
6. ~~`npm install` reports 10 vulnerabilities~~ Fixed: Next.js 16.5.2, the background-removal package removed from dependencies; `npm audit` reports 0.
7. **Scores are worked out on the server, from what the learner says they did.** A forged number is ignored, but someone who scripts the requests can still send the perfect replies and plate without playing. Making that harder needs the server to follow the game live (a server-issued round per level).
8. **Speaking needs Chrome or Edge** (other browsers fall back to typing or the hint), and the recogniser sends audio to the browser vendor's service. It recognises words; it does not score pronunciation.
9. **Teacher edits to the pre/post-test** after students have taken it make the two scores less comparable; the editor warns about this.

## Suggested next steps

1. Replace the Thai mortar mockup (`thai/plate.svg`, a top-down clay krok) and give each restaurant its own chef and customer sprites.
2. Update `Presentation_Script.docx`: it predates multiple guests per level, the ID card, lessons, practice, tests, speaking mode and the teacher back office.
3. Use the existing `themeColors`.
4. Review the speaking coach with the school's privacy rules (student voices go to Google) before wider use.
