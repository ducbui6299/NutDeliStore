"use client";
import { useResource } from "../../../lib/use-resource";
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
function loadCatalog<T>(path: string, signal: AbortSignal) {
  return catalogRequest<T>(path, { signal });
}
export function useCatalogResource<T>(path: string | null, version = 0) {
  return useResource(
    path,
    version,
    loadCatalog<T>,
    "Chưa thể tải dữ liệu. Vui lòng thử lại.",
  );
}
export function mutationHeaders(csrf: string) {
  return { "Content-Type": "application/json", "X-CSRF-Token": csrf };
}
