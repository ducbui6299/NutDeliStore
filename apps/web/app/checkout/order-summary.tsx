"use client";
import { Card, Stack, Text, Alert } from "@mantine/core";
import type { CartQuote } from "@nutdeli/contracts";
import classes from "./checkout.module.css";
export const money = (amount: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    amount,
  );
export function OrderSummary({
  quote,
  receipt = false,
}: {
  quote: Omit<CartQuote, "fingerprint">;
  receipt?: boolean;
}) {
  return (
    <Stack gap="sm" className={classes.summary}>
      <Text fw={600}>{quote.shopName}</Text>
      {quote.lines.map((line) => (
        <Card key={line.variantId} withBorder>
          <Text fw={600}>
            {line.productName} · {line.variantLabel}
          </Text>
          <Text>
            {line.quantity} × {money(line.unitPrice)} = {money(line.lineTotal)}
          </Text>
          <Text>
            {line.mode === "in-stock" ? "Hàng có sẵn" : "Hàng đặt trước"}
          </Text>
          {line.mode === "pre-order" && <Text>{line.preparationEstimate}</Text>}
        </Card>
      ))}
      <Text>Tiền hàng: {money(quote.subtotal)}</Text>
      <Text>Phí giao hàng (một lần): {money(quote.shippingFee)}</Text>
      <Text
        size="xl"
        fw={700}
        data-testid={receipt ? "receipt-total" : "checkout-total"}
      >
        Tổng cộng: {money(quote.grandTotal)}
      </Text>
      {quote.deliveryTogether && (
        <Alert color="green">
          Hàng có sẵn và hàng đặt trước được giao chung khi đủ hàng, chỉ tính
          một phí giao hàng.
        </Alert>
      )}
    </Stack>
  );
}
