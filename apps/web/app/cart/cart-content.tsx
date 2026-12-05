"use client";
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Group,
  NumberInput,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import Link from "next/link";
import {
  CART_LIMITS,
  type CartQuote,
  type CartLineIssue,
} from "@nutdeli/contracts";
import { useCart } from "./cart-provider";
const money = (amount: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    amount,
  );
export function CartContent() {
  const { lines, ready, notice, changeQuantity, remove, applyQuote } =
    useCart();
  const selectionKey = JSON.stringify(
    lines
      .map(({ productId, variantId, quantity }) => ({
        productId,
        variantId,
        quantity,
      }))
      .sort((a, b) => a.variantId.localeCompare(b.variantId)),
  );
  const [result, setResult] = useState<{
    key: string;
    quote?: CartQuote;
    issues?: CartLineIssue[];
    error?: string;
  }>({ key: "" });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!ready || selectionKey === "[]") return;
    const controller = new AbortController();
    let active = true;
    fetch("/api/cart/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines: JSON.parse(selectionKey) }),
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const body = await response.json();
        if (!active) return;
        if (!response.ok) {
          setResult({
            key: selectionKey,
            issues: body.issues ?? [],
            error: body.error?.message ?? "Chưa thể cập nhật báo giá.",
          });
          return;
        }
        const quote = body as CartQuote;
        setResult({ key: selectionKey, quote });
        applyQuote(quote.lines);
      })
      .catch(() => {
        if (active)
          setResult({
            key: selectionKey,
            error: "Chưa thể cập nhật báo giá. Vui lòng thử lại.",
          });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [selectionKey, ready, revision, applyQuote]);
  const current = result.key === selectionKey ? result : null;
  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  return (
    <Stack gap="lg">
      <Title order={1}>Giỏ hàng</Title>
      {notice && (
        <Alert color="yellow" role="status">
          {notice}
        </Alert>
      )}
      {!ready ? (
        <Text>Đang tải giỏ hàng…</Text>
      ) : !lines.length ? (
        <Text>Giỏ hàng đang trống.</Text>
      ) : (
        <>
          <Text size="sm">
            Thêm vào giỏ không giữ hàng. Giá và tình trạng sẽ được cửa hàng kiểm
            tra lại.
          </Text>
          {lines.map((line) => (
            <Card key={line.variantId} withBorder>
              <Stack gap="sm">
                <Link href={"/products/" + line.productId}>
                  {line.productName}
                </Link>
                <Text fw={600}>{line.variantLabel}</Text>
                <Text>
                  {line.mode === "pre-order"
                    ? "Hàng đặt trước · " + line.preparationEstimate
                    : "Hàng có sẵn"}
                </Text>
                <Text>
                  {money(line.unitPrice)} / sản phẩm · Tạm tính dòng:{" "}
                  {money(line.unitPrice * line.quantity)}
                </Text>
                <Group align="end">
                  <NumberInput
                    label={"Số lượng " + line.variantLabel}
                    value={line.quantity}
                    min={1}
                    max={CART_LIMITS.quantity}
                    allowDecimal={false}
                    allowNegative={false}
                    clampBehavior="strict"
                    onChange={(value) => {
                      if (typeof value === "number")
                        changeQuantity(line.variantId, value);
                    }}
                    w={180}
                  />
                  <Button
                    variant="subtle"
                    color="red"
                    onClick={() => remove([line.variantId])}
                  >
                    Xóa {line.variantLabel}
                  </Button>
                </Group>
                {current?.issues
                  ?.filter((issue) => issue.variantId === line.variantId)
                  .map((issue) => (
                    <Alert key={issue.variantId} role="alert" color="red">
                      {issue.message}
                    </Alert>
                  ))}
              </Stack>
            </Card>
          ))}
          <Text data-testid="estimated-subtotal" fw={600}>
            Tạm tính sản phẩm: {money(subtotal)}
          </Text>
          {current?.quote ? (
            <Stack gap="xs" role="status">
              <Text>Báo giá đã cập nhật</Text>
              <Link href="/checkout">Tiến hành đặt hàng</Link>
              <Text>Tiền hàng: {money(current.quote.subtotal)}</Text>
              <Text>
                Phí giao hàng (một lần): {money(current.quote.shippingFee)}
              </Text>
              <Text data-testid="quoted-total" size="xl" fw={700}>
                Tổng cộng: {money(current.quote.grandTotal)}
              </Text>
              {current.quote.deliveryTogether && (
                <Alert color="green">
                  Hàng có sẵn và hàng đặt trước được giao chung khi đủ hàng, chỉ
                  tính một phí giao hàng.
                </Alert>
              )}
            </Stack>
          ) : current?.error ? (
            <Alert role="alert" color="red">
              {current.error}
            </Alert>
          ) : (
            <Text role="status">Đang cập nhật báo giá…</Text>
          )}
          {!!current?.issues?.length && (
            <Button
              color="red"
              variant="light"
              onClick={() =>
                remove(current.issues!.map((issue) => issue.variantId))
              }
            >
              Xóa các dòng không còn phù hợp
            </Button>
          )}
          <Button
            variant="light"
            onClick={() => {
              setResult({ key: "" });
              setRevision((value) => value + 1);
            }}
          >
            Cập nhật báo giá
          </Button>
        </>
      )}
      <Link href="/">Tiếp tục xem sản phẩm</Link>
    </Stack>
  );
}
