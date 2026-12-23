# En Passant

A chess training web app: play the computer, review games, solve puzzles and track progress. Stockfish runs in the browser. The site works offline after the first visit and can be installed as an app. Accounts and Pro billing are optional and run on a small Bun server.

## Tech stack

- React 19, TypeScript and Vite 8
- chess.js and Stockfish 19 Lite (WebAssembly)
- Bun server with SQLite (`bun:sqlite`)
- Better Auth for social sign-in
- Stripe for Pro billing
- Service worker for offline use

## Requirements

- [Bun](https://bun.sh) (latest version)

## Setup

```bash
git clone https://github.com/EdylanATP/en-passant.git
cd en-passant
bun install
cp .env.example .env
```

Edit `.env` and fill in only the values you need. The app runs without account or Stripe keys. Add those keys to turn on social sign-in and Pro billing. Never commit `.env`.

## Run (development)

Start the API server in one terminal:

```bash
bun run dev:api
```

Start the Vite front-end server in a second terminal:

```bash
bun run dev
```

Open <http://127.0.0.1:5173>. The API runs on port 3001, and Vite sends `/api` requests to it. If you test sign-in locally, set `APP_URL=http://127.0.0.1:5173` in `.env`.

## Build and run (production)

```bash
bun run build
bun run start
```

`bun run build` checks the front-end types and writes the static site to `dist/`. `bun run start` serves the API and `dist/` on <http://127.0.0.1:4173> by default. Set `PORT`, `HOST` and `APP_URL` for your server. The build uses relative asset paths, so the same `dist/` works at the site root and in a subfolder.

## Deploy to GitHub Pages (static demo)

Every push to `main` runs `.github/workflows/deploy-pages.yml`. The workflow tests and builds the front end, then publishes it at `https://<username>.github.io/en-passant/`.

The GitHub Pages site is a static demo. Play, analysis, puzzles, training and offline mode work. Accounts, cloud sync and Pro billing need the Bun server, so they do not work there.

## Test and checks

```bash
bun run test       # run all tests (bun test tests)
bun run typecheck  # check front-end and server types
bun run lint       # run oxlint
```

## Environment variables

Copy `.env.example` to `.env`. Bun loads `.env` automatically, and Git ignores it.

### Server

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4173` | HTTP port |
| `HOST` | `127.0.0.1` | Address the server listens on |
| `APP_URL` | `http://127.0.0.1:4173` | Public site URL; used for sign-in callbacks and Stripe redirects |
| `DATABASE_PATH` | `data/enpassant.sqlite` | SQLite database file (created automatically) |
| `AUTH_DATABASE_PATH` | same as `DATABASE_PATH` | Optional separate SQLite file for accounts |
| `COOKIE_SECRET` | auto-generated | Optional secret for signing guest cookies |
| `BETTER_AUTH_SECRET` | uses `COOKIE_SECRET` or a generated secret | Secret for account sessions; set a random 32+ character value in production |

### Accounts (optional)

Sign-in turns on for a provider when its keys are set. Register this callback URL with each provider: `{APP_URL}/api/auth/callback/{provider}` (`google`, `apple`, `github`, `discord` or `microsoft`).

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in |
| `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (or `APPLE_CLIENT_SECRET`) | Apple sign-in; needs a public HTTPS domain |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub sign-in |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | Discord sign-in |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID` | Microsoft sign-in (`MICROSOFT_TENANT_ID` defaults to `common`) |

### Stripe (optional, needed for Pro)

| Variable | Purpose |
| --- | --- |
| `STRIPE_SECRET_KEY` | Pro Checkout and billing portal |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook at `{APP_URL}/api/stripe/webhook` |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key for the site |
| `STRIPE_PRICE_ID_MONTHLY`, `STRIPE_PRICE_ID_YEARLY` | Optional recurring Price IDs; when empty, Checkout uses inline prices ($5/month and $45/year) |
