import { Suspense } from "react";
import { Skeleton } from "@mantine/core";
import { Products } from "./products";
export default function ProductsPage() {
  return (
    <Suspense fallback={<Skeleton height={300} />}>
      <Products />
    </Suspense>
  );
}
