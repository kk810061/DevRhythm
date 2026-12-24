# DevRhythm

All your coding practice in one place.

DevRhythm pulls your public stats from LeetCode, Codeforces, CodeChef, GeeksforGeeks and GitHub into a single dashboard, and keeps a calendar of upcoming contests.

**Live demo:** https://full-stack-development-sigma-two.vercel.app

![DevRhythm overview](docs/screenshots/overview-headless.png)

## Features

- One dashboard for problems solved, streaks and activity across every platform
- A detailed stats page for each platform, including contest ratings
- Daily problems from LeetCode and GeeksforGeeks
- A calendar of upcoming contests and events
- An AI Coach in the corner of every page that reviews your last 7 days (optional, needs a Groq or Gemini API key)
- Just add your usernames. No platform passwords needed.

## Run it locally

You need Node.js 20+ and MongoDB.

```bash
npm ci
npm run dev
```

Open http://localhost:5173.

Settings go in `backend/.env` (copy `backend/.env.example` to start):

- `MONGODB_URI`: your MongoDB connection string
- `JWT_SECRET`: any long random string
- `GITHUB_TOKEN` (optional): a GitHub token with no extra permissions. Without it, GitHub allows only 60 requests an hour.
- `GROQ_API_KEY` and `GEMINI_API_KEY` (optional): either one turns on AI Coach. With both, Gemini steps in when Groq fails. Create them at [GroqCloud](https://console.groq.com/keys) and [Google AI Studio](https://aistudio.google.com/apikey). On Gemini's free tier, Google may use the stats sent to it to improve its products. Summaries are capped at 3 a day per user and 100 a day for the whole site; change the caps with `AI_USER_DAILY_LIMIT` and `AI_SITE_DAILY_LIMIT`.

## Deploy to Vercel

The frontend and the API deploy together as one Vercel project. `vercel.json` builds the site, and `api/index.js` runs the Express API as a serverless function.

1. Create a free MongoDB Atlas database, and under Network Access allow `0.0.0.0/0` so Vercel can reach it.
2. Import this repository on Vercel and keep the default settings.
3. Add the environment variables `MONGODB_URI`, `JWT_SECRET` and (optionally) `GITHUB_TOKEN`, `GROQ_API_KEY` and `GEMINI_API_KEY`.
4. Deploy. Every push to `main` deploys again.

## Checks

```bash
npm run lint
npm test
npm run build
```

## Built with

React and Vite for the frontend, Express and MongoDB for the backend.

Some animated UI components are adapted from [React Bits](https://reactbits.dev).
