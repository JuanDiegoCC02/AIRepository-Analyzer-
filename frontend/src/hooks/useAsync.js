/*
    Runs `task(signal)` when the component mounts and whenever `deps` change.
    It cancels the request in flight on cleanup, ignores cancellations and
    offers `reload()`. Replaces the "load / error / cancel" code that every
    page used to repeat.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export function useAsync(task, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [version, setVersion] = useState(0);
  const taskRef = useRef(task);

  useEffect(() => {
    taskRef.current = task;
  });

  useEffect(() => {
    const controller = new AbortController();

    setState((current) => ({ ...current, error: null, loading: true }));

    Promise.resolve()
      .then(() => taskRef.current(controller.signal))
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, error: null, loading: false });
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.code === "aborted") return;

        setState((current) => ({ ...current, error, loading: false }));
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((n) => n + 1), []);

  return { ...state, reload };
}
