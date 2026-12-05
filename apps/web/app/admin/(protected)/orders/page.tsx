import { Suspense } from "react";
import { Skeleton } from "@mantine/core";
import { Orders } from "./orders";
export default function OrdersPage() {
  return (
    <Suspense fallback={<Skeleton height={300} />}>
      <Orders />
    </Suspense>
  );
}
