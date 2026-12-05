"use client";
import { useEffect, useState } from "react";
import { Alert, Button, Stack, Text, Title } from "@mantine/core";
import Link from "next/link";
import type { OrderReceipt } from "@nutdeli/contracts";
import { OrderSummary } from "../../checkout/order-summary";
import classes from "../../checkout/checkout.module.css";
export function ReceiptContent({ code }: { code: string }) {
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const secret = window.location.hash.slice(1);
    Promise.resolve().then(async () => {
      if (!/^[a-f0-9]{64}$/.test(secret)) {
        if (active)
          setError("Liên kết xác nhận không hợp lệ hoặc thiếu quyền truy cập.");
        return;
      }
      try {
        const response = await fetch(
          "/api/orders/" + encodeURIComponent(code),
          {
            headers: { "X-Receipt-Secret": secret },
            cache: "no-store",
            referrerPolicy: "no-referrer",
            signal: controller.signal,
          },
        );
        if (!response.ok) throw new Error();
        const body: OrderReceipt = await response.json();
        if (!active) return;
        setReceipt(body);
        setError("");
        try {
          const saved = localStorage.getItem("nutdeli.checkout-attempt.v1");
          if (saved && JSON.parse(saved).receiptSecret === secret)
            localStorage.removeItem("nutdeli.checkout-attempt.v1");
        } catch {
          /* Receipt access does not depend on writable browser storage. */
        }
      } catch {
        if (active)
          setError(
            "Chưa thể mở xác nhận. Vui lòng kiểm tra liên kết riêng tư và thử lại.",
          );
      }
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [code, revision]);
  return (
    <Stack gap="lg">
      {receipt ? (
        <>
          <Title order={1}>Đặt hàng thành công</Title>
          <Text fw={700}>Mã đơn: {receipt.code}</Text>
          <Text>
            {
              {
                pending: "Chờ xác nhận",
                confirmed: "Đã xác nhận",
                shipping: "Đang giao",
                completed: "Đã giao",
                cancelled: "Đã hủy",
                returned: "Đã hoàn hàng",
              }[receipt.status]
            }
          </Text>
          <Text>Thanh toán COD khi nhận hàng</Text>
          <Alert color="yellow">
            Hãy lưu liên kết riêng tư này để xem lại đơn hàng. Bất kỳ ai có liên
            kết đều có thể xem thông tin người nhận; chỉ chia sẻ với người bạn
            tin tưởng.
          </Alert>
          <Stack gap="xs" className={classes.recipient}>
            <Title order={2} size="h3">
              Thông tin người nhận
            </Title>
            <Text>{receipt.recipient.name}</Text>
            <Text>{receipt.recipient.phone}</Text>
            <Text>{receipt.recipient.address}</Text>
            {receipt.recipient.note && (
              <Text>Ghi chú: {receipt.recipient.note}</Text>
            )}
          </Stack>
          <OrderSummary quote={receipt} receipt />
        </>
      ) : error ? (
        <>
          <Title order={1}>Xác nhận đơn hàng</Title>
          <Alert color="red" role="alert">
            {error}
          </Alert>
          <Button
            variant="light"
            onClick={() => {
              setError("");
              setRevision((v) => v + 1);
            }}
          >
            Thử lại xác nhận
          </Button>
        </>
      ) : (
        <Text role="status">Đang tải xác nhận đơn hàng…</Text>
      )}
      <Link href="/">Tiếp tục xem sản phẩm</Link>
    </Stack>
  );
}
