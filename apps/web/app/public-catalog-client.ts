"use client";
import { useResource } from "../lib/use-resource";

async function loadPublicCatalog<T>(
  path: string,
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch(path, { cache: "no-store", signal });
  if (!response.ok) throw new Error("CATALOG_UNAVAILABLE");
  return response.json() as Promise<T>;
}

export function usePublicCatalog<T>(
  path: string | null,
  version = 0,
  initial?: { data?: T; error?: string },
) {
  return useResource(
    path,
    version,
    loadPublicCatalog<T>,
    "Chưa thể tải dữ liệu. Vui lòng kiểm tra bộ lọc hoặc thử lại.",
    initial,
  );
}
