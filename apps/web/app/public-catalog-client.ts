"use client";
import { useEffect, useRef, useState } from "react";
export function usePublicCatalog<T>(
  path: string | null,
  version = 0,
  initial?: { data?: T; error?: string },
) {
  const key = path + ":" + version;
  const seed = useRef(initial);
  const first = useRef(true);
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error?: string;
  }>({ key, ...initial });
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (seed.current) return;
    }
    if (!path) return;
    const controller = new AbortController();
    let current = true;
    fetch(path, {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("CATALOG_UNAVAILABLE");
        return response.json() as Promise<T>;
      })
      .then((data) => {
        if (current) setResult({ key, data });
      })
      .catch(() => {
        if (current)
          setResult({
            key,
            error:
              "Chưa thể tải dữ liệu. Vui lòng kiểm tra bộ lọc hoặc thử lại.",
          });
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [path, key]);
  return {
    data: result.key === key ? result.data : undefined,
    error: result.key === key ? result.error : undefined,
    loading: !!path && (result.key !== key || (!result.data && !result.error)),
  };
}
