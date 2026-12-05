import { Suspense } from "react";
import { Skeleton } from "@mantine/core";
import { Categories } from "./categories";
export default function CategoriesPage() {
  return (
    <Suspense fallback={<Skeleton height={200} />}>
      <Categories />
    </Suspense>
  );
}
