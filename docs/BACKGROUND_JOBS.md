# Background analyses (jobs)

Analyzing a repository can take up to a minute and comparing several can take
minutes. Keeping one HTTP request open that long is fragile (proxy timeouts,
closed tabs, several users at once). Since Phase 13 the web app starts a **job**
and polls its status; a **worker** process runs it.

The synchronous endpoints `POST /api/analyze/` and `POST /api/compare/` still
work and are unchanged (scripts, tests and API clients can keep using them).

## Flow

1. `POST /api/jobs/analyze/` or `/api/jobs/compare/` validates the input like the
   synchronous endpoints, creates a job and answers `202`.
2. The worker (`python manage.py run_worker`) takes the oldest queued job,
   runs the same service the synchronous endpoint uses and stores the result.
3. The client calls `GET /api/jobs/<id>/` every few seconds until the status is
   `succeeded` or `failed`.

Statuses: `queued` → `running` → `succeeded` | `failed`.

## Endpoints (all need a JWT access token)

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/jobs/analyze/` | Body `{"repository_url": "https://github.com/o/r"}`. 202 with the job. |
| POST | `/api/jobs/compare/` | Body `{"repository_urls": [2 to 4 urls]}`. 202 with the job. |
| GET | `/api/jobs/` | The 10 most recent jobs of the user (no results). |
| GET | `/api/jobs/<uuid>/` | Status. Includes `result` when `succeeded`, `error` when `failed`, `queue_position` when `queued`. |

Job example while waiting:

```json
{"id": "6f1c…", "kind": "analyze", "status": "queued", "queue_position": 2,
 "repository_urls": ["https://github.com/facebook/react"],
 "created_at": "…", "started_at": null, "finished_at": null}
```

Failed job (same `code`s as the synchronous endpoints):

```json
{"id": "…", "status": "failed",
 "error": {"code": "github_repository_not_found", "message": "…", "status": 404}}
```

Extra error codes: `too_many_active_jobs` (429, at most 3 queued/running jobs
per user), `job_timeout` (a job stuck in `running` for more than 15 minutes,
because the worker died, is marked failed) and `analysis_failed` (unexpected
error; the details are only in the server log).

## Security

- A job belongs to the user who created it. Reading someone else's job returns
  `404` (it does not reveal that the job exists). Job ids are random UUIDs.
- Start requests use the same validation and the same throttles
  (`analyze` 60/hour, `compare` 20/hour) as the synchronous endpoints.
  Reading is limited to 3000/hour per user.
- Errors saved in a job never contain the text of the original exception.
- Job responses send `Cache-Control: no-store`.
- Finished jobs are deleted after 7 days.

## Running the worker

Local development, in a second terminal (venv active):

```powershell
cd backend
python manage.py run_worker
```

Without a running worker, jobs stay `queued` forever. `--once` processes what is
queued and exits; `--poll-interval 2` sets the idle wait in seconds.

Docker: `docker compose up --build` starts the `worker` service as well.
Keep **one** worker while throttles and caches live in process memory (see
`docker-entrypoint.sh`); several workers need a shared cache (Redis) first.
