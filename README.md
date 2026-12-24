# Quiz Game — Step 1 (base app, Supabase, quiz editor)

A Kahoot-style live quiz app. This repo holds **Step 1** only:

- Next.js (App Router, TypeScript, Tailwind CSS)
- Supabase for the database and host sign-in (email magic link)
- Quiz editor: title, questions, 2–4 answers each, one correct answer, time limit per question, reorder, delete, preview, save
- Hosts see their own saved quizzes and can reopen them
- Row-level security: a host can only read and write their own quizzes, questions and options

Join/lobby, live game loop, scoring and player screens come in later steps.

## Local run

```bash
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev
```

Open http://localhost:3000.

Environment variables (also set in Vercel → Project → Settings → Environment Variables):

| Name | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → Data API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API Keys (publishable key or legacy anon key) |

Supabase Auth → URL Configuration must allow these redirect URLs:

- `http://localhost:3000/auth/callback`
- `https://<your-vercel-domain>/auth/callback`

The database schema is in `supabase/migrations/0001_quiz_editor.sql`.
