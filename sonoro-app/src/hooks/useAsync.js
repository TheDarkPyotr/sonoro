import { useCallback, useEffect, useRef, useState } from 'react';

// Run an async function and track { loading, error, data }, re-running when `deps`
// change or `retry()` is called. Errors are captured (never thrown during render) so
// pages can show a clear error + retry affordance (FR-012, SC-007). The latest result
// wins; stale in-flight calls are ignored on unmount/re-run.
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [nonce, setNonce] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const retry = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, error: null, data: null });
    Promise.resolve()
      .then(() => fnRef.current())
      .then((data) => {
        if (!cancelled) setState({ loading: false, error: null, data });
      })
      .catch((error) => {
        if (!cancelled) setState({ loading: false, error, data: null });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  return { ...state, retry };
}
