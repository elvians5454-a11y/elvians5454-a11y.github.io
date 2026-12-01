# Nimbo

Nimbo is a small adaptive learning app for Richard Dwamenah (Elvians). A learner picks a goal, takes a short placement, then practises skills whose difficulty moves with their answers. Progress stays on the device. There is no account and no server.

## Run it

```bash
npm install
npm test
npm run dev
```

The dev server is at [http://127.0.0.1:43123](http://127.0.0.1:43123).

```bash
npm run build
npm run preview
```

`preview` serves the production build, including the service worker, on the same port. Install it from the browser once that build is running. The dev server does not register a service worker, so refresh stays predictable while you edit.

## Publish

GitHub Pages hosts the production build. The workflow in `.github/workflows/pages.yml` builds `dist` and publishes it. The public repository is [elvians5454-a11y.github.io](https://github.com/elvians5454-a11y/elvians5454-a11y.github.io), so the site is the domain root, [https://elvians5454-a11y.github.io/](https://elvians5454-a11y.github.io/). The service worker is registered at `/sw.js`, and the manifest `start_url` and `scope` are `/`. Vite’s base stays `/`.

On GitHub: Settings → Pages → Build and deployment → Source: GitHub Actions. Pushing `main` runs the workflow. A copy of `index.html` is written to `404.html` so a refresh on a client route still loads the app.

## What the first version does

- Onboarding asks for a name, a goal subject, and six placement questions.
- Three subjects ship as JSON: Math basics, English vocabulary, and Science basics. Each skill has a short lesson and a bank of multiple-choice and numeric questions.
- The engine keeps a Bayesian Knowledge Tracing mastery estimate per skill, an Elo-style ability and per-question difficulty, and an SM-2 review card. The next question is chosen so the expected chance of a correct answer sits near 70–85%. Fast answers move the ratings more than slow ones.
- The dashboard shows mastery, a daily streak, accuracy for the last seven days, and a recommended next lesson.
- Saves go to IndexedDB, with a localStorage mirror. Nothing leaves the device.
- An open practice round is part of that save, so a refresh, a closed tab, or a dropped connection continues the same question.
- From the dashboard, save a Nimbo file and open it on another phone or computer. There is still no account.

## Keep learning offline, and on another device

The production build registers a service worker. After one visit, the lessons open with no connection. A banner says when you are offline. Install Nimbo from the browser (or add it to the home screen) and it opens like an app.

To move progress, use **Save a copy** on the dashboard. On a phone that can share files, that button opens the share sheet. On another device, choose **Bring in a file**. The file looks like this:

```json
{ "kind": "nimbo-learner", "exportedAt": 0, "snapshot": { "version": 1 } }
```

`snapshot` is the same object the app stores locally. Bringing a file in replaces the progress on that device.

## Add a subject

Add a JSON file in `src/content/subjects/`. Nimbo loads every `*.json` file there. Give it a unique `id`, an `order`, a `hue`, and one or more skills. Question ids must be unique across the whole app and should start with the skill id, for example `fractions-half-1`.

The sample below shows the shape. A skill needs at least four questions or `npm test` will reject the file.

```json
{
  "id": "fractions",
  "title": "Fractions",
  "tagline": "Parts of a whole.",
  "blurb": "Halves, quarters, and comparing fractions.",
  "hue": "#5b6cff",
  "order": 4,
  "skills": [
    {
      "id": "fractions-half",
      "title": "Halves",
      "summary": "One of two equal parts.",
      "lesson": {
        "title": "Split it in two",
        "ideas": ["Two equal parts make halves.", "One half is written 1/2."],
        "example": {
          "prompt": "A sandwich cut into 2 equal pieces",
          "walkthrough": "Each piece is 1/2 of the sandwich."
        }
      },
      "questions": [
        {
          "id": "fractions-half-1",
          "type": "choice",
          "prompt": "Which shows one half?",
          "choices": ["1/3", "1/2", "2/2", "1/4"],
          "answer": 1,
          "difficulty": 1,
          "expectedSeconds": 12,
          "explanation": "1/2 means one of two equal parts."
        }
      ]
    }
  ]
}
```

`type` is `choice` (the `answer` is the index of the correct choice) or `numeric` (`answer` is a number, and optional `tolerance` allows a range). `difficulty` is 1 (warm-up) through 5 (challenge). `expectedSeconds` is the time Nimbo treats as a steady answer; faster or slower changes the Elo step and the SM-2 quality.

Regenerate the app icons from the SVGs with `npm run icons` if you change the mark. That script uses `sharp`, which is a dev dependency.

## How a practice round adapts

Authored levels map onto an Elo scale (level 1 is 760, then 900, 1040, 1180, 1320). A new learner starts at ability 1000, which puts level 1 inside the target band. Each answer updates:

- mastery with Bayesian Knowledge Tracing (`src/engine/bkt.ts`)
- ability and that question’s difficulty with an Elo step scaled by response time (`src/engine/elo.ts`)
- the next review date with SM-2 (`src/engine/sm2.ts`)

`src/engine/select.ts` picks the unused question whose expected success is closest to 70–85%, with a small boost for cards that are already due. The practice screen says whether the next item steps up, eases off, or stays put.

## Save format, and a later Supabase plug-in

`LearnerRepository` in `src/data/repository.ts` is the only door the UI uses. `createRepository(createBrowserStore())` is the default. `createRemoteRepository(client, learnerId)` is the same door for a backend. The client is three functions you supply; this repo does not install a Supabase SDK and does not read a key.

A free Supabase project can store one row per learner:

```sql
create table learner_snapshots (
  id text primary key,
  snapshot jsonb not null,
  updated_at timestamptz not null default now()
);
```

Then, in app code you write yourself when you are ready:

```ts
import { createClient } from '@supabase/supabase-js'
import { createRemoteRepository } from './src/data/repository'

const supabase = createClient(url, publishableKey)
const repository = createRemoteRepository({
  async fetchSnapshot(id) {
    const { data, error } = await supabase.from('learner_snapshots').select('snapshot').eq('id', id).maybeSingle()
    if (error) throw error
    return data?.snapshot ?? null
  },
  async upsertSnapshot(id, snapshot) {
    const { error } = await supabase.from('learner_snapshots').upsert({
      id,
      snapshot,
      updated_at: new Date().toISOString(),
    })
    if (error) throw error
  },
  async deleteSnapshot(id) {
    const { error } = await supabase.from('learner_snapshots').delete().eq('id', id)
    if (error) throw error
  },
}, learnerId)
```

Keep the publishable key out of git. Turn on row level security before anyone but you can reach the table. Until you do that wiring, Nimbo never asks for a secret and never makes a network call of its own.

## Offline

The production build emits `sw.js`, which precaches the app shell, fonts, and icons. After one online visit, a refresh works offline. Lessons are bundled, so practice does not need a connection either.

## Nimbo AI tutor

Nimbo AI is the home screen. It chats on any topic, stores facts you share in “What I remember,” and can save to-dos, notes, and practice lessons. Set `VITE_TUTOR_URL` to the Worker (see `.env.example`). The default is `https://nimbo-tutor.elvians.workers.dev`. If that URL is unreachable, or the browser is offline, lessons, notes, and memory still work and the chat says it cannot connect. Lessons stay at `/learn`.

The Worker lives in `worker/`. `worker/wrangler.toml` binds Workers AI as `AI` and does not contain a token. The model is `@cf/meta/llama-3.1-8b-instruct`. Deploy it separately with `npx wrangler deploy` from `worker/`.

## Contact

Questions about Nimbo: [info@elvians.fi](mailto:info@elvians.fi).
