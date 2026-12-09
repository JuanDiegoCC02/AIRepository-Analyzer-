# Frontend: AI Repository Analyzer

React + Vite + JavaScript. It talks to the Django API (`/api`) using JWT.
The interface is in Spanish.

## Getting started

```powershell
npm install
Copy-Item .env.example .env
npm test
npm run dev        # http://localhost:5173
```

The backend must be running at `VITE_API_URL` (default `http://127.0.0.1:8000/api`).
Always open `http://localhost:5173` (not `127.0.0.1:5173`): that is the origin allowed by CORS.

Backend requirement: add `CORS_EXPOSE_HEADERS = ["Retry-After"]` to `backend/config/settings.py`
so the browser can read how long to wait after a 429 or 503.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | `http://127.0.0.1:8000/api` | Base URL of the API, without a trailing slash |

`frontend/.env` is separate from `backend/.env`. Anything starting with `VITE_` is
included in the browser bundle, so never put secrets in it.

## Features

- Register, log in and log out. The session is restored after a page reload.
- Analyze a GitHub repository and see scores, strengths, weaknesses, recommendations and the summary.
- List your analyzed repositories (paginated) and view each one's history with a score chart.
- Compare 2 to 4 repositories side by side, with the winner of each dimension.

## Security notes

- The access token lives only in memory. The refresh token is kept in `sessionStorage`
  (cleared when the tab closes). An XSS attack could read it, so all API text is rendered as
  plain React text (never `dangerouslySetInnerHTML`) and GitHub links are checked with
  `isSafeGithubUrl`. The stricter alternative is an HttpOnly cookie, which needs backend changes.
- The token is only sent to API paths: `buildUrl` rejects external URLs.
- Token refresh is single-flight, because the backend rotates refresh tokens.
- In production, serve the site over HTTPS with these headers:
  `Content-Security-Policy: default-src 'self'; connect-src 'self' <API URL>; frame-ancestors 'none'`
  and `X-Content-Type-Options: nosniff`. A CSP is not set in `index.html` because it breaks the
  Vite dev server.

## Project structure

| Folder | Contents |
|---|---|
| `src/lib` | Pure, tested logic: API client, token store, validation, formatting |
| `src/context` | Authentication state |
| `src/components` | Reusable UI pieces |
| `src/pages` | One component per route |

Tests use the built-in Node runner: `npm test`.