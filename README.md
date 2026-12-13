# Nanwang's Vocabulary Website

A website for learning vocabulary from popular books, built with React + TypeScript (client), Express + TypeScript (server), and Firebase (Firestore + Storage).

## Project structure

```
VocabProject/
  client/    React app (Vite) — Home, View Materials, Study Tools, About Me, Login
  server/    Express API — talks to Firebase Admin SDK (Firestore for metadata/stats/users, Storage for PDFs/images)
```

There's no public "submit a list" page — real lists are added by you with the `yarn add-list` script (see "Adding a real list" below). The API only exposes read endpoints for lists (`GET /api/lists`, `GET /api/lists/preview`, `GET /api/lists/:id/download`, `GET /api/stats`, `POST /api/stats/visit`).

**The vocabulary library is open to everyone — no login required.** `GET /api/lists`, `GET /api/flashcard-sets`, downloading any published list, and reading any published flashcard set's cards are all public. Logging in only matters for two things: an admin's token also surfaces their draft (unpublished) content, and **Study Tools** (personal flashcards + the Quiz Game) is still login-only, since those are private to an account. See "Set up Authentication" below for how login itself is wired up.

**View Materials** (`/materials`) shows both PDF vocabulary lists and premade flashcard sets side by side, visible to any visitor instantly. Flashcard sets are created and managed by admins only (see "Creating premade flashcard sets" below) but studyable by anyone at `/materials/sets/:id` — word on one side, a definition or picture on the other, with Previous/Next navigation (same viewer as the personal flashcards on Study Tools, just read-only for non-admins).

## 1. Set up Firebase

You need a Firebase project (free "Spark" plan is fine to start — Storage requires the paid "Blaze" plan, but that's optional, see below).

1. Go to the [Firebase console](https://console.firebase.google.com/) and create a project.
2. Enable **Firestore Database** (production mode is fine). This is free on the Spark plan and is all you need to run the site.
3. Go to Project Settings → Service Accounts → "Generate new private key". This downloads a JSON file — keep it secret, do not commit it.
4. **Storage is optional for now.** If you haven't upgraded to the Blaze plan yet, skip it — PDFs will be saved to disk on the server instead (see below). Once you do upgrade, enable Storage and note your **Storage bucket** name from Project Settings → General (looks like `your-project.appspot.com` or `your-project.firebasestorage.app`).

## 2. Configure the server

```
cd server
cp .env.example .env
```

Edit `server/.env`:
- `FIREBASE_SERVICE_ACCOUNT` — paste the **entire contents** of the service account JSON file as a single line.
- `FIREBASE_STORAGE_BUCKET` — leave this **blank** for now. Without it, PDFs you add go to `server/uploads/` on local disk and are served from there — viewing, downloading, and stats all work exactly the same. Once you upgrade to Blaze and enable Storage, fill this in and restart the server to switch to Firebase Storage automatically.
- `PORT` — defaults to 5050.

Install and run:
```
cd server
yarn install
yarn dev
```

## 3. Set up Authentication

The login/signup forms talk to Firebase Authentication directly from the browser (the Express server never sees passwords — it only verifies the ID token the client hands it).

1. In the [Firebase console](https://console.firebase.google.com/), go to **Authentication** → Sign-in method → enable **Email/Password**.
2. Go to Project Settings → General → "Your apps" → add a **Web app** (the `</>` icon) if you don't have one yet. Give it any nickname; you don't need Firebase Hosting.
3. Copy the `firebaseConfig` values it shows you (`apiKey`, `authDomain`, `projectId`, `appId`).

## 4. Configure and run the client

```
cd client
cp .env.example .env
```

Edit `client/.env` and fill in `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` with the values from step 3 above. `VITE_API_URL` already defaults to `http://localhost:5050`.

```
yarn install
yarn dev
```

Open the printed local URL (usually `http://localhost:5173`).

## 5. (Optional) Flag a preview list

Logged-out visitors now see the entire published library on View Materials, not just a sample — so this step is no longer part of getting the site running. It's left over from before that changed, when `GET /api/lists/preview` was the only list logged-out visitors could see; the endpoint and the `isPreview` flag it reads still work if you want a designated "sample" list for some other purpose (e.g. linking one directly from the Home page later), but nothing in the app calls it today.

```
cd server
yarn seed:preview
```

This is safe to re-run any time (e.g. to replace the sample content) — it replaces whichever list was previously flagged as the preview.

## 6. Adding, editing, and removing lists

The easiest way: once you're an admin, go to **View Materials** (`/materials`) and use the "+ Add List" button at the top of the Vocabulary Lists section — fill in a name, creator, genre, a **Section**, date, and the PDF. (The "name" is the display title shown on the card — separate from the PDF's own filename. The "Section" is which top-level group the list appears under — "Vocab from Popular Books" or "SAT Vocab" — see "Sections" in Notes below.) It's created as a **draft**, visible only to admins, so you can double-check it before anyone else sees it; hit **Publish** on the card when it's ready (and **Unpublish** any time to pull it back). Each list card also has an **Edit List** link (change the name/creator/genre/section/date, and optionally swap in a new PDF — leave the file field blank to keep the current one) and **Delete List** (removes both the Firestore entry and the PDF file itself). All of this is enforced server-side (`requireAdmin` on every write route in `server/src/routes/lists.ts`), not just hidden in the UI.

There's also a CLI script for bulk or scripted adds, which — unlike the web form — publishes immediately:

```
cd server
yarn add-list <path-to-pdf> --creator "Name" --genre "Genre" [--title "Name"] [--category popular-books|sat-vocab] [--date YYYY-MM-DD]
```

Example:
```
yarn add-list ~/Downloads/wonder-vocab.pdf --creator "Mr. Alvarez" --genre "Realistic Fiction" --title "Wonder Vocabulary List"
```

- `--title` is optional — if omitted, it's derived from the PDF's filename (e.g. `wonder-vocab.pdf` → "wonder vocab").
- `--category` is optional and defaults to `popular-books`; the only other valid value is `sat-vocab` (see `server/src/categories.ts`).
- `--date` is optional and defaults to today.
- `--genre` can be anything, but stick to one of `Fantasy`, `Adventure / Mystery`, `Science Fiction`, `Realistic Fiction`, `Historical Fiction`, `Nonfiction`, `Other` (see `client/src/genres.ts`) so it groups with the existing sections on the View Materials page instead of getting its own.

## 7. Granting admin access

Every account is a **member** by default. Members can use the site normally but don't see the admin controls on View Materials (adding/editing/publishing/deleting lists and flashcard sets). To make someone an **admin**:

1. Have them log in or sign up at least once (this creates their `users/{uid}` document in Firestore automatically, with `role: "member"`).
2. In the [Firebase console](https://console.firebase.google.com/) → Firestore Database → `users` collection, find their document (you can match it by the `email` field) and change `role` from `"member"` to `"admin"`.
3. Have them reload the site. The admin controls on View Materials appear once their role is picked up.

There's no in-app way to grant admin — it's deliberately database-only, so nobody can self-promote.

## 8. Creating premade flashcard sets

Once you're an admin, go to **View Materials** (`/materials`) and scroll to the "Flashcard Sets" section — you'll see a "+ New Flashcard Set" button that members don't get. Give it a title, genre, and **Section** ("Vocab from Popular Books" or "SAT Vocab" — see "Sections" in Notes below); it's created as a **draft**, invisible to everyone but admins (so you can build it out without members seeing a blank or half-finished set). Click "Preview Set" to open its page and start adding cards — word + definition, word + picture, or picture + picture.

When it's ready, hit **Publish** (next to the set on View Materials, or at the top of the set's own page) to make it visible to every member. You can **Unpublish** it again any time — e.g. to fix something — and it instantly disappears from members' view again without losing any of its cards. Only admins can add, edit, or delete cards, or delete the set entirely.

## 9. Quiz Game

Every logged-in member (not just admins) gets a **Quiz Game** tab on **Study Tools** (`/study`), next to **Flashcards**. It's a timed multiple-choice quiz built from that member's own personal flashcards — nothing to set up, it just uses whatever's already in their Flashcards tab. `"definition"` cards quiz both directions (word → definition and definition → word); `"picture"` cards quiz both directions too (picture → word and word → picture, with the picture options rendered as images). `"picture-picture"` cards aren't included, since there's no word or definition to prompt with or answer in text. The wrong answers for each question are drawn from the member's *other* flashcards of the same type — e.g. if they have cards for "nice" and "angry", one of the wrong options when asked to define "nice" will be "angry"'s definition. A member needs at least 2 flashcards of a compatible type before the quiz has anything to generate; otherwise it just says so instead of showing a Start button.

The time limit defaults to 2 minutes and can be changed (1–10 minutes) before starting. Each correct answer is worth 100 points; the question deck reshuffles and keeps going if time remains after working through every question once. See `client/src/components/QuizGame.tsx` for the question-generation and timer logic — it's entirely client-side, since it only ever uses flashcards the member already fetched.

## Notes / things you can adjust later

- **Genres**: the View Materials page uses a fixed genre list defined in `client/src/genres.ts` (`GENRES` constant) to order sections, for both lists and flashcard sets. Edit that array to add/remove genres.
- **Sections**: separate from genre, every list and flashcard set also has a `category` field — either `popular-books` ("Vocab from Popular Books") or `sat-vocab` ("SAT Vocab") — defined in `client/src/categories.ts` and `server/src/categories.ts` (`CATEGORIES` constant, kept in sync by hand since the client and server are separate TypeScript projects). View Materials has two big toggle buttons near the top, one per section, that filter both the Vocabulary Lists and Flashcard Sets areas at once — clicking a button shows only that section's lists (still grouped by genre underneath) and sets (flat grid), hiding the other section entirely until you switch back. The server rejects any value outside the two on create/edit (`POST`/`PUT` in `routes/lists.ts` and `POST` in `routes/flashcardSets.ts`). To add a third section, add an entry to both `CATEGORIES` constants and the server will start accepting it.
- **Lists**: every `lists` Firestore document has a `published` field, same pattern as flashcard sets — new lists (via the web form) start as drafts, visible only to admins, until published; the CLI script (`yarn add-list`) publishes immediately. Reads (`GET /api/lists`, downloading a published list) are open to everyone; edits, the publish toggle, and deletion are all admin-gated server-side (`server/src/routes/lists.ts`), including the download route itself for a draft (a draft list's PDF can't be fetched by a non-admin even with a direct link — only a published one can).
- **Flashcard sets**: stored as two Firestore collections — `flashcardSets` (one doc per set: title, genre, cardCount, published) and `flashcardSetCards` (one doc per card, with a `setId` field pointing back to its set). See `server/src/routes/flashcardSets.ts`. Reads are open to everyone for published sets, no login required; unpublished (draft) sets are only readable by admins, enforced server-side on both the set list and the cards list — not just hidden in the UI. Writes (create/edit/delete set or card, publish/unpublish) require `requireAdmin`, the same middleware used throughout the admin-only routes.
- **Card types**: every flashcard (personal or in a set) is `"definition"` (word front, definition back), `"picture"` (word front, picture back), or `"picture-picture"` (picture front, picture back — no word). Shared validation and image-upload/cleanup logic lives in `server/src/cardFields.ts`, used by both `server/src/routes/flashcards.ts` (personal) and `flashcardSets.ts` (premade). On the client, the same form and flip-card components (`client/src/components/FlashcardForm.tsx`, `FlashcardTile.tsx`) back both Study Tools and the flashcard-set admin/viewer page.
- **Quiz Game high scores**: every `users/{uid}` document has a `quizHighScore` field (defaults to `0` on profile creation). `PATCH /api/users/me/quiz-score` is the only way to change it — it reads the current value and writes back `Math.max(current, score)`, so a slow network retry or a replayed request can never lower it. The client calls this once per finished quiz (`client/src/components/QuizGame.tsx`), regardless of whether that run actually beat the previous best.
- **Statistics**: "site visits" increment once per browser session (tracked via `sessionStorage`) when the app loads. "Downloads" increment each time someone downloads a list PDF, via the `/api/lists/:id/download` endpoint, which redirects to the actual file (local disk or Firebase Storage, whichever is active). Tracking always runs regardless of who's visiting. There's no page for viewing these counts anymore (the old admin-only Stats page was removed) — `GET /api/stats` still exists and is still admin-gated, so you can check the numbers by calling it directly with an admin's ID token if you ever want to.
- **Roles**: every signup gets a `users/{uid}` Firestore document with `role: "member"`, created automatically on first login by `GET /api/users/me` (see `server/src/routes/users.ts`). The server checks this field — never anything sent by the client — before allowing admin-only actions (list/flashcard-set management, `GET /api/stats`), via the `requireAdmin` middleware in `server/src/middleware/auth.ts`. See "Granting admin access" above to promote someone.
- **PDF storage**: handled by `server/src/storage.ts`. It automatically uses Firebase Storage if `FIREBASE_STORAGE_BUCKET` is set, otherwise falls back to local disk (`server/uploads/`, gitignored). The server logs which one is active on startup. Note that local storage doesn't survive a redeploy to most hosting platforms — it's meant for local development until you're on Blaze.
- **Adding/editing a list's PDF never routes the file through our own API.** Vercel serverless functions cap request bodies at 4.5MB, which a real multi-page vocab-list PDF can easily exceed — routing the bytes through `POST`/`PUT /api/lists` would fail for anything but small files (the browser sees a generic "Failed to fetch", since Vercel's platform rejects the oversized request before Express ever runs). Instead, the client calls `POST /api/lists/upload-url` first, which returns a short-lived Firebase Storage signed URL (`getPdfUploadTarget()` in `storage.ts`); the browser `PUT`s the PDF there directly, then calls `POST`/`PUT /api/lists` with just the resulting `storagePath`/`fileUrl` plus the usual metadata — a small JSON payload, regardless of the PDF's size. In local-disk mode (no `FIREBASE_STORAGE_BUCKET`) the signed URL is replaced by `PUT /api/lists/upload-local/:filename`, a plain Express route that isn't constrained by Vercel since it never runs there. This requires the Storage bucket's CORS policy to allow `PUT` from the site's own origins — set once via `yarn setup-storage-cors` (`server/src/setupStorageCors.ts`); re-run it if you add a new deployment alias or recreate the bucket.
- **Firestore security rules**: for a fast start, everything currently goes through the Express server using the Admin SDK, which bypasses Firestore/Storage security rules. If you later want the client to talk to Firebase directly, you'll need to write proper security rules.
- **Auth model**: the client sends a Firebase ID token (`user.getIdToken()`) as `Authorization: Bearer <token>` whenever it's logged in, or as a `?token=` query param for downloads (since those are plain browser navigations, not `fetch` calls). `server/src/middleware/auth.ts` has two gates: `requireAuth` rejects a request with no valid token (used for Study Tools' personal flashcards/quiz score and every admin-only write), while `optionalAuth` verifies a token if one is present but lets the request through either way (used for `GET /api/lists`, `GET /api/flashcard-sets`, and `GET /api/flashcard-sets/:id/cards`, so a logged-in admin's token still surfaces their drafts, but no token is required just to browse). Either way, a present token is always verified with the Admin SDK (`admin.auth().verifyIdToken`); nothing is cached or trusted client-side.
- **Preview list**: exactly one Firestore `lists` document has `isPreview: true` at a time (set by `yarn seed:preview`). It's purely a leftover flag now — see "(Optional) Flag a preview list" above — since every published list is downloadable without login, not just this one.
- **About Me page**: content can be extended later — see `client/src/pages/About.tsx`.
