"use client";
import { useEffect, useRef, useState } from "react";

type ResourceResult<T> = { data?: T; error?: string };

export function useResource<T>(
  path: string | null,
  version: number,
  load: (path: string, signal: AbortSignal) => Promise<T>,
  failureMessage: string,
  initial?: ResourceResult<T>,
) {
  const key = path + ":" + version;
  const seed = useRef(initial);
  const first = useRef(true);
  const [result, setResult] = useState<ResourceResult<T> & { key: string }>({
    key,
    ...initial,
  });
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (seed.current) return;
    }
    if (!path) return;
    const controller = new AbortController();
    let current = true;
    load(path, AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]))
      .then((data) => {
        if (current) setResult({ key, data });
      })
      .catch(() => {
        if (current) setResult({ key, error: failureMessage });
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [path, key, load, failureMessage]);
  return {
    data: result.key === key ? result.data : undefined,
    error: result.key === key ? result.error : undefined,
    loading: !!path && (result.key !== key || (!result.data && !result.error)),
  };
}
