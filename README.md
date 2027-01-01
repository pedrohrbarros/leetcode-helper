# leetcode-helper

Backend API for sketching solutions to LeetCode questions. The frontend lives in
[leetcode-helper-ui](https://github.com/pedrohrbarros/leetcode-helper-ui).

## Stack

- Node.js 24 or later, which runs the TypeScript source directly (no build step)
- [Bun](https://bun.com) to install packages and run scripts
- [Elysia](https://elysiajs.com) with the `@elysiajs/node` adapter
- [Supabase](https://supabase.com) as the database, through `@supabase/server`
- TypeScript, used for type checking only

## Data source

Questions come from [alfa-leetcode-api](https://github.com/alfaarghya/alfa-leetcode-api),
an unofficial LeetCode API. You can use another one by changing `LEETCODE_API_URL`, as long as it
has the same routes and response format.

The public server, `https://alfa-leetcode-api.onrender.com`, is rate limited and can be slow to respond after
being idle. Its author recommends running it locally during development:

```bash
docker run -p 3000:3000 alfaarghya/alfa-leetcode-api:2.0.4
```

Then set `LEETCODE_API_URL=http://localhost:3000` in `.env` before starting this server.

That API can't search, and its public server limits how many requests we can send per hour. So only the
list of questions uses it; searches and single questions come directly from
`https://leetcode.com/graphql`. LeetCode doesn't document this endpoint, so it could change.

## Getting started

1. Copy `.env.example` to `.env` and fill it in (see [Configuration](#configuration)).
2. Install the dependencies and start the server:

```bash
bun install
bun run dev
```

The API runs at http://localhost:3001.

## Scripts

| Script | What it does |
|---|---|
| `bun run dev` | Starts the server and restarts it on changes |
| `bun run start` | Starts the server |
| `bun run test` | Runs the automated tests |
| `bun run migrate` | Applies new database migrations to Supabase |
| `bun run typecheck` | Checks types without generating files |

## Configuration

Variables are read from `.env`, which git ignores. The server doesn't start if a required one is
missing.

| Environment variable | Default | Description |
|---|---|---|
| `GITHUB_CLIENT_ID` | Required | Client ID of the GitHub OAuth app |
| `GITHUB_CLIENT_SECRET` | Required | Client secret of the GitHub OAuth app |
| `GITHUB_CALLBACK_URL` | Required | Callback URL registered in the GitHub OAuth app |
| `SESSION_SECRET` | Required | Random key for signing session cookies |
| `FRONTEND_URL` | Required | Where users are sent after signing in |
| `PORT` | `3001` | Port the API listens on |
| `LEETCODE_API_URL` | Required | Address of the LeetCode API |
| `SUPABASE_URL` | Required | Address of the Supabase project |
| `SUPABASE_SECRET_KEY` | Required | Secret key with full database access; keep it on the server |

### Production

The backend is deployed on Render and the frontend on Vercel. These values differ from local development:

| Environment variable | Production value |
|---|---|
| `FRONTEND_URL` | `https://leetcode-helper-ui.vercel.app` |
| `GITHUB_CALLBACK_URL` | `https://leetcode-helper-ui.vercel.app/auth/github/callback` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | From a separate GitHub OAuth app with the callback URL above |
| `SESSION_SECRET` | A different random key from the local one |

The callback uses the frontend's address because the frontend passes `/auth/...` requests on to the
backend, so the session cookie is saved where the frontend can read it. Render sets `PORT`.

## Endpoints

| Method | Path | Response |
|---|---|---|
| `GET` | `/health` | `{ "status": "ok" }` when the server is running |
| `GET` | `/auth/github` | Redirects to GitHub to sign in |
| `GET` | `/auth/github/callback` | Where GitHub returns the user; starts the session |
| `POST` | `/auth/logout` | Ends the session in this browser |
| `GET` | `/questions` | A page of LeetCode questions |
| `GET` | `/questions/search?text=` | Up to 10 questions matching a title, slug or number |
| `GET` | `/questions/:slug` | One question with its description, hints, starting code and examples |
| `GET` | `/whiteboard-sessions` | The signed-in user's sessions, latest first |
| `GET` | `/whiteboard-sessions/:id` | One of the user's sessions with its question and saved code |
| `DELETE` | `/whiteboard-sessions/:id` | Deletes one of the user's sessions and its code |
| `PUT` | `/whiteboard-sessions/:id/codes` | Saves the code of one part of the question |
| `POST` | `/whiteboard-sessions` | Creates a session for a question |

### `GET /questions`

| Query parameter | Default | Allowed values |
|---|---|---|
| `page` | `1` | 1 or more |
| `limit` | `20` | 1 to 100 |

```json
{
  "total": 4152,
  "questions": [
    {
      "id": "1",
      "title": "Two Sum",
      "slug": "two-sum",
      "difficulty": "Easy",
      "paid_only": false,
      "tags": ["Array", "Hash Table"]
    }
  ]
}
```

### `GET /questions/:slug`

`slug` is the question's name in its LeetCode URL, such as `two-sum`. It can contain lowercase
letters, numbers and hyphens.

```json
{
  "id": "1",
  "title": "Two Sum",
  "slug": "two-sum",
  "difficulty": "Easy",
  "paid_only": false,
  "tags": ["Array", "Hash Table"],
  "link": "https://leetcode.com/problems/two-sum",
  "description_html": "<p>...</p>",
  "hints": ["..."],
  "languages": [{ "name": "C++", "slug": "cpp", "starting_code": "class Solution {..." }],
  "example_inputs": ["[2,7,11,15]\n9"],
  "signature": {
    "kind": "function",
    "name": "twoSum",
    "params": [
      { "name": "nums", "type": "integer[]" },
      { "name": "target", "type": "integer" }
    ],
    "return_type": "integer[]",
    "output_param": null,
    "returns_output_size": false
  }
}
```

- `description_html` is HTML from an external source, so sanitize it before rendering.
- Paid-only questions have a `null` `description_html` and no hints.
- Each example input has one JSON value per line, in the order of `params`. LeetCode only gives the expected
  answers inside the description.
- `signature` describes what the user must write, so the examples can be run against it. When `output_param`
  is a number, the answer is that parameter after the function changes it. When `returns_output_size` is also
  `true`, only its first items count, and the function returns how many.
- For design questions, such as LRU Cache, `signature` is
  `{ "kind": "class", "name", "constructor_params", "methods": [{ "name", "params", "return_type" }] }`. Their
  inputs have two lines: the methods to call and the values for each one.
- `signature` is `null` when the examples can't be run, such as for SQL questions or when LeetCode prepares
  the input with code that it doesn't share.

### `GET /whiteboard-sessions`

```json
[
  {
    "id": "7c0f5c0e-...",
    "question_slug": "two-sum",
    "question_title": "Two Sum",
    "created_at": "2026-12-28T12:00:00+00:00",
    "updated_at": "2026-12-28T12:00:00+00:00"
  }
]
```

### `GET /whiteboard-sessions/:id`

Returns the session in the format above, plus a `question` in the format of `GET /questions/:slug` and the
saved `codes`, latest first. It returns `404` if the session doesn't exist or belongs to someone else.

```json
{
  "codes": [
    {
      "part_index": 0,
      "language": "python3",
      "code": "print('hello')",
      "updated_at": "2026-12-28T12:00:00+00:00"
    }
  ]
}
```

### `DELETE /whiteboard-sessions/:id`

Permanently deletes the session and all its code, and returns `{ "deleted": true }`. It returns
`{ "deleted": false }` if the session doesn't exist or belongs to someone else.

### `PUT /whiteboard-sessions/:id/codes`

Send the whole code of one part as JSON:

```json
{ "part_index": 0, "language": "python3", "code": "print('hello')" }
```

- `part_index` is the part's position in the question, starting at 0.
- `language` is a language slug from the question's `languages`.
- `code` can have up to 50,000 characters; longer code returns `422`.

It replaces the code saved for the same part and language, moves the session to the top of the list and
returns `{ "saved": true }`. It returns `404` if the session doesn't exist or belongs to someone else.

### `POST /whiteboard-sessions`

Send `{ "question_slug": "two-sum" }` as JSON. The title comes from LeetCode. It returns `201` and the
new session, in the same format as above.

### Authentication

Users sign in with GitHub (OAuth with `state` and PKCE). The app requests no extra permissions and
doesn't store the GitHub access token.

The session is a signed, HTTP-only cookie that lasts 7 days and holds the user's ID, username and
avatar. It isn't stored in the database, so it can't be ended remotely before it expires. Changing
`SESSION_SECRET` ends all sessions.

Each login adds the user to the `users` table, or updates their username, avatar and last login time.
If that fails, the user isn't signed in.

The `/questions` and `/whiteboard-sessions` routes require signing in. Any GitHub account can sign in. To protect another
route, add `requires_login: true` to its options; its handler then also receives the `user`.

### Errors

| Status | When |
|---|---|
| `400` | The login attempt is invalid or has expired |
| `401` | The user isn't signed in |
| `404` | The question or session doesn't exist |
| `422` | A parameter is invalid |
| `502` | The LeetCode API, GitHub or the database failed or can't be reached |

## Database

`src/database.ts` connects to Supabase with the secret key, which bypasses Row Level Security, so
every query on personal data must filter by the signed-in user.

| Table | What it stores |
|---|---|
| `users` | One row per person, identified by their GitHub user ID |
| `whiteboard_sessions` | A user's work on one LeetCode question; a user can have many. It doesn't store the drawing yet |
| `part_codes` | The code for one part of a session's question; one row per part and language |

Deleting a user also deletes their whiteboard sessions, and deleting a session deletes its code. The tables can't be read with the
publishable key.

Database changes are SQL files in `supabase/migrations`, and `bun run migrate` applies the ones that
haven't run yet, after asking for confirmation. Connect the Supabase CLI to the project once first:

```bash
bunx supabase login
bunx supabase link --project-ref <project-ref>   # The first part of SUPABASE_URL
```

Then:

```bash
bun run migrate --dry-run   # Shows what would run
bun run migrate
```

Create a new file with `bunx supabase migration new <name>`. Don't edit a file that has already been
applied, because it won't run again.

## Tests

Run them with `bun run test`. Plain `bun test` starts Bun's own test runner instead, which this
project doesn't use.

Tests use Node's built-in test runner. GitHub and the LeetCode API are simulated, so they need no
internet connection or real credentials. Their fake settings are in `.env.test`.

| File | What it checks |
|---|---|
| `test/session.test.ts` | Sessions can't be altered or used after they expire |
| `test/auth.test.ts` | The GitHub login, including rejected and cancelled logins, saving the user, and logout |
| `test/questions.test.ts` | The question routes, required sign-in, invalid parameters and API failures |
| `test/signature.test.ts` | Which questions can have their examples run, and how |
| `test/whiteboard-sessions.test.ts` | Listing, opening, creating and deleting sessions, and saving code, only for the signed-in user |

On every push and pull request, GitHub Actions runs the type check and the tests on Node.js 24, the
oldest supported version. The workflow is in `.github/workflows/test.yml` and needs no secrets.

## Code conventions

| Kind | Style | Example |
|---|---|---|
| Variables, parameters and our own data fields | `snake_case` | `timeout_ms`, `paid_only` |
| Functions | `camelCase` | `getQuestion` |
| Classes and types | `PascalCase` | `LeetCodeAPIError` |

Names defined by libraries or external APIs keep their original style.

## Bun settings

`bunfig.toml` changes two defaults:

- Bun doesn't load `.env` by itself, so the tests never receive real credentials.
- Bun's shared package cache is off, because linking it into a folder synced by OneDrive can leave
  installs incomplete.

## Project structure

```
src/
  app.ts            Defines the app's routes and error handling, and exports the App type
  auth.ts           Defines the login routes
  config.ts         Reads and checks the environment variables
  database.ts       Connects to Supabase
  github.ts         Talks to GitHub to identify the user
  index.ts          Starts the server
  leetcode-api.ts   Fetches questions from alfa-leetcode-api and simplifies them
  login-check.ts    Adds the requires_login option to routes
  part-codes.ts     Saves and reads the code of each part of a question
  session.ts        Creates and reads the signed session
  signature.ts      Works out how to run a question's examples
  users.ts          Saves users to the database
  whiteboard-sessions.ts   Reads, creates, updates and deletes whiteboard sessions
supabase/
  migrations/       SQL files that create the database tables
test/
  helpers.ts        Sends test requests and simulates external APIs
  *.test.ts         Tests, one file per area
```
