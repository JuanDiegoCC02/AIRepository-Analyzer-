import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "../lib/apiClient.js";
import { getJob } from "../lib/endpoints.js";
import { MAX_POLL_FAILURES, forgetJob, isFinished, jobError, normalizeJob, pollDelay, recallJob, rememberJob } from "../lib/jobs.js";

const IDLE = { phase: "idle", job: null, result: null, error: null };

export function useJobRunner(kind) {
  const [state, setState] = useState(IDLE);
  const controller = useRef(null);
  const timer = useRef(null);

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    controller.current?.abort();
    controller.current = null;
  }, []);

  const poll = useCallback(
    (id, signal, attempt = 0, failures = 0) => {
      timer.current = setTimeout(async () => {
        if (signal.aborted) return;

        try {
          const job = normalizeJob(await getJob(id, signal));

          if (signal.aborted) return;
          if (!job) throw new ApiError({ code: "bad_response", message: "La respuesta del servidor no es válida." });

          if (job.status === "succeeded") {
            forgetJob(kind);
            setState({ phase: "done", job, result: job.result, error: null });
          } else if (job.status === "failed") {
            forgetJob(kind);
            setState({ phase: "error", job, result: null, error: jobError(job) });
          } else {
            setState({ phase: job.status, job, result: null, error: null });
            poll(id, signal, attempt + 1, 0);
          }
        } catch (error) {
          if (signal.aborted || error?.code === "aborted") return;

          if (error?.status === 404) {
            forgetJob(kind);
            setState({ ...IDLE });
            return;
          }

          // Brief network problem: try again a few times before giving up.
          if (error?.code === "network" || error?.code === "timeout" || error?.status >= 500) {
            if (failures + 1 < MAX_POLL_FAILURES) {
              poll(id, signal, attempt + 1, failures + 1);
              return;
            }
          }

          setState((current) => ({ ...current, phase: "error", error }));
        }
      }, attempt === 0 ? 400 : pollDelay(attempt));
    },
    [kind],
  );

  const follow = useCallback(
    (id) => {
      stop();
      controller.current = new AbortController();
      poll(id, controller.current.signal);
    },
    [poll, stop],
  );

  const start = useCallback(
    async (begin) => {
      stop();
      setState({ ...IDLE, phase: "starting" });

      const own = new AbortController();

      controller.current = own;

      try {
        const job = normalizeJob(await begin(own.signal));

        if (own.signal.aborted) return;
        if (!job) throw new ApiError({ code: "bad_response", message: "La respuesta del servidor no es válida." });

        rememberJob(kind, job.id);
        setState({ phase: job.status === "running" ? "running" : "queued", job, result: null, error: null });
        follow(job.id);
      } catch (error) {
        if (own.signal.aborted || error?.code === "aborted") return;

        setState({ ...IDLE, phase: "error", error });
      }
    },
    [follow, kind, stop],
  );

  const reset = useCallback(() => {
    stop();
    forgetJob(kind);
    setState({ ...IDLE });
  }, [kind, stop]);

  useEffect(() => {
    const id = recallJob(kind);

    if (id) {
      setState({ phase: "queued", job: null, result: null, error: null });
      follow(id);
    }

    return stop;
  }, [kind, follow, stop]);

  const busy = ["starting", "queued", "running"].includes(state.phase);

  return { state, busy, start, reset, finished: isFinished(state.job?.status) };
}
