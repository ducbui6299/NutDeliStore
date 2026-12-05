"use client";
import { useEffect, useState } from "react";
export async function catalogRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch("/api/admin" + path, {
    ...options,
    cache: "no-store",
    credentials: "same-origin",
  });
  if (response.status === 401) {
    window.location.replace("/admin/login?expired=1");
    throw new Error("Phiên làm việc đã hết hạn.");
  }
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      data.error?.message || "Chưa thể tải dữ liệu. Vui lòng thử lại.",
    );
  return data as T;
}
export function useCatalogResource<T>(path: string | null, version = 0) {
  const key = path + ":" + version;
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error?: string;
  }>({ key: "" });
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let current = true;
    catalogRequest<T>(path, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
    })
      .then((data) => {
        if (current) setResult({ key, data });
      })
      .catch(() => {
        if (current)
          setResult({ key, error: "Chưa thể tải dữ liệu. Vui lòng thử lại." });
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
export function mutationHeaders(csrf: string) {
  return { "Content-Type": "application/json", "X-CSRF-Token": csrf };
}
