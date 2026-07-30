# Huấn Luyện Viên Giảng Dạy — Instructional Coach App

A free-to-use Vietnamese-language app for teachers: it asks for subject, grade,
topic, and skill, then generates a strategy card with activities, considerations,
an on-demand illustrative image, and a ready-to-paste video prompt for Google's
free video tools.

## What's in this project

```
coach-app/
├── netlify/functions/
│   ├── coach.js            ← calls Gemini for the strategy card (text)
│   ├── generate-image.js   ← calls Gemini's image model on demand
│   └── systemPrompt.js     ← the instructional-coach system prompt (edit wording here)
├── public/
│   └── index.html          ← the whole frontend (no build step needed)
├── netlify.toml
├── package.json
└── .env.example
```

## Step 1 — Get a Gemini API key

1. Go to https://aistudio.google.com/apikey
2. Create a **new** Google Cloud project just for this app (don't reuse one with billing on — enabling billing on a project removes its free tier entirely, even for calls that would've been free).
3. Generate an API key. Keep it secret — don't paste it into the frontend code, ever.

## Step 2 — Test locally

1. Install the Netlify CLI once: `npm install -g netlify-cli`
2. In this folder, copy `.env.example` to `.env` and paste in your real key:
   ```
   cp .env.example .env
   ```
3. Run:
   ```
   netlify dev
   ```
4. Open the local URL it gives you (usually `http://localhost:8888`) and try
   the flow end to end — including generating an image — before deploying.

## Step 3 — Push to GitHub

```
git init
git add .
git commit -m "Instructional coach app"
```
Create a new repo on GitHub and push (Claude Code can do this part for you if
you ask, or use the GitHub website's "upload" flow if you'd rather not touch
the command line).

## Step 4 — Deploy on Netlify

1. Go to https://app.netlify.com → "Add new site" → "Import an existing project" → connect your GitHub repo.
2. Netlify will auto-detect the settings from `netlify.toml` (publish dir `public`, functions dir `netlify/functions`) — you shouldn't need to change anything.
3. Before the first deploy finishes mattering: go to **Site settings → Environment variables** and add:
   - `GEMINI_API_KEY` = your real key
   - `ACCESS_CODE` = a simple shared password, e.g. `lac2026` (optional but recommended — see below)
4. Deploy. Netlify gives you a free `something.netlify.app` URL immediately. Share that with teachers.

## About the access code

Because the Gemini API key is shared across everyone who uses your app, it's
worth gating it with a simple password so a random visitor (or a bot) can't
burn through your daily free-tier quota. Set `ACCESS_CODE` in Netlify, tell
teachers the password, and the app will ask for it on the first screen. This
is not real security — just a speed bump against casual abuse.

## About cost

- **Text (coach.js)**: uses `gemini-2.5-flash`, which is free within Google's
  rate limits (roughly 250 requests/day, 10 requests/minute as of mid-2026).
  If you outgrow that, paid usage is roughly $0.30 per million input tokens /
  $2.50 per million output tokens — a single coaching response is pennies.
- **Images (generate-image.js)**: uses `gemini-2.5-flash-image` ("Nano
  Banana"), roughly $0.02–$0.04 per image. Not free, but cheap — a hundred
  images a month is a couple of dollars.
- **Video**: intentionally NOT wired into the API — it's the most expensive
  media type by far. Instead, the app hands the teacher a ready-made prompt
  and instructions to paste into the free Gemini app or Google Flow, which
  give a daily free credit allowance of their own.

Check current numbers at https://ai.google.dev/gemini-api/docs/pricing before
you scale up, since Google adjusts free-tier limits and model names fairly
often.

## Editing the coaching prompt

All the instructional-design logic lives in `netlify/functions/systemPrompt.js`.
You can edit the Vietnamese wording there directly — no need to touch the
function logic in `coach.js` unless you're changing the JSON structure itself
(in which case you'd also need to update how `public/index.html` reads the
response).
