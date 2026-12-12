# AI Repository Analyzer: API reference

Base URL (development): `http://127.0.0.1:8000/api/`

All endpoints except the ones under `/auth/` (register, login and refresh)
need a JWT access token:

```
Authorization: Bearer <access_token>
```

Errors always use this shape (the text of internal errors is never exposed):

```json
{ "error": { "code": "github_repository_not_found", "message": "..." } }
```

| Status | Code | When |
|---|---|---|
| 400 | `invalid_repository_url` / field errors | The URL or a parameter is not valid |
| 401 | (DRF) | Missing or invalid token |
| 404 | `github_repository_not_found` | The repository does not exist or is private. In `/compare/` the body also has `repository_url` |
| 429 | (DRF) | You exceeded your usage limit. Check the `Retry-After` header |
| 502 | `github_request_failed` / `github_upstream_access_error` / `github_service_error` | GitHub failed |
| 503 | `github_rate_limit_exceeded` | GitHub is limiting the shared quota. Has `Retry-After` and `retry_after_seconds` |

## Authentication (`/api/auth/`)

| Endpoint | Body | Answer |
|---|---|---|
| `POST /auth/register/` | `username` (3 to 30 letters, numbers, `.`, `-`, `_`), `email` (optional), `password` | `201` with `id`, `username`, `email` |
| `POST /auth/token/` | `username`, `password` | `200` with `access` (valid 15 minutes) and `refresh` (valid 1 day) |
| `POST /auth/token/refresh/` | `refresh` | `200` with a new `access` and a new `refresh`. The old refresh token stops working |
| `POST /auth/logout/` (needs token) | `refresh` | `204`. That refresh token is invalidated |
| `GET /auth/me/` (needs token) | none | `id`, `username`, `email` |

- Passwords go through Django's validators (minimum length, common
  passwords, only digits, similarity to the username). The error lists
  what failed under `password`.
- Wrong credentials always answer `401` with the same message, whether the
  user exists or not.
- Limits per IP: 10 logins per minute, 5 registrations per hour and 30
  refreshes per minute (`429` when exceeded).
- `ALLOW_REGISTRATION=false` in `.env` closes sign-ups (`403`,
  code `registration_disabled`).

## POST `/analyze/`

Analyzes one repository and saves the analysis in your history.

```json
{ "repository_url": "https://github.com/owner/repository" }
```

Main fields of the response: `repository`, `analysis` (scores 0 to 100 and
`score_version`), `analysis_result`, `health`, `maturity`, `evaluation`
(trend against the previous analysis), `recommendations`, `data_quality`
(`complete` and `missing` when GitHub could not provide some data),
`community_signals` (what each part of the community score earned) and
`summary_source` (`"ai"` or `"template"`).

Each analysis has `score_version` (currently 6) and `is_partial` (`true` when
GitHub could not provide some data). Analyses are only compared with others of
the same score version and the same completeness, so a formula change or a
GitHub failure never looks like a real trend.

The community score (version 6) does not use stars or forks. It measures how
people use the issue tracker in the 50 most recently updated issues and pull
requests: items opened from outside the team, how many are closed, how fast,
and how much discussion they get. Bots are ignored.

Limit: 60 analyses per hour per user.

## POST `/compare/`

Compares 2 to 4 different repositories.

```json
{ "repository_urls": ["https://github.com/a/one", "https://github.com/b/two"] }
```

Response: `repositories` (one summary each), `dimensions` (for popularity,
activity, documentation, maintainability, code_quality and community:
`scores`, `winner`, `leaders`, `margin`, `verdict`), `overall`, `summary`
(`best_overall`, `wins`), `highlights` and `warnings`.

`verdict` is `clear` (5 or more points of difference), `close`, `tie` or
`unknown`. `winner` is `null` on a tie.

Limit: 20 comparisons per hour per user.

## GET `/repositories/`

Repositories you analyzed, most recently updated first.

Query parameters: `limit` (1 to 100, default 50) and `offset` (default 0).
Response: `count` (total), `limit`, `offset`, `repositories`.

## GET `/repositories/<id>/`

Repository data and your analyses of it (newest first). Same `limit` and
`offset`. Response: `repository`, `analyses_count`, `limit`, `offset`,
`analyses`.

## GET `/repositories/<id>/history/`

Your analysis history of a repository (newest first). Same `limit` and
`offset`. Response: `repository`, `repository_id`, `count`, `limit`,
`offset`, `history`.

## Usage limits

Besides the per-endpoint limits above, every user has a global limit of
1000 requests per hour, and anonymous clients 100 per hour. Limits are kept
in the local cache of each server process.

## Environment variables

See `backend/.env.example`: database, `SECRET_KEY`, `GITHUB_TOKEN`
(raises the GitHub quota from 60 to 5000 requests per hour),
`CORS_ALLOWED_ORIGINS`, `PRODUCTION`, `GITHUB_RESOURCES_CACHE_SECONDS` and
the `AI_*` variables of the AI summary (provider `gemini` or `anthropic`).
