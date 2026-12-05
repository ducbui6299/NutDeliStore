"use client";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  Alert,
  Button,
  Card,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import Link from "next/link";
import type {
  CartQuote,
  CartLineIssue,
  OrderRequest,
  OrderRecipient,
} from "@nutdeli/contracts";
import { useCart } from "../cart/cart-provider";
import { OrderSummary } from "./order-summary";
const ATTEMPT_STORAGE_KEY = "nutdeli.checkout-attempt.v1";
const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
const phone = (value: string) => value.replace(/[\s().-]/g, "");
function restoreAttempt(raw: string): OrderRequest {
  if (raw.length > 30000) throw new Error();
  const value = JSON.parse(raw) as OrderRequest;
  if (
    !value ||
    !Array.isArray(value.lines) ||
    !value.lines.length ||
    value.lines.length > 50 ||
    ![value.attemptKey, value.receiptSecret, value.acceptedFingerprint].every(
      (v) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v),
    ) ||
    !value.recipient ||
    ![
      value.recipient.name,
      value.recipient.phone,
      value.recipient.address,
      value.recipient.note,
    ].every((v) => typeof v === "string") ||
    value.lines.some(
      (v) =>
        !/^[a-f0-9]{24}$/.test(v.productId) ||
        !/^(?:[a-f0-9]{24}|[a-f0-9]{32})$/.test(v.variantId) ||
        !Number.isSafeInteger(v.quantity) ||
        v.quantity < 1 ||
        v.quantity > 1000,
    )
  )
    throw new Error();
  return value;
}
export function CheckoutContent() {
  const cart = useCart();
  const [hydrated, setHydrated] = useState(false);
  const [attempt, setAttempt] = useState<OrderRequest | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const [changed, setChanged] = useState(false);
  const [result, setResult] = useState<{
    key: string;
    quote?: CartQuote;
    issues?: CartLineIssue[];
    error?: string;
  }>({ key: "" });
  const selectionKey = JSON.stringify(
    cart.lines
      .map(({ productId, variantId, quantity }) => ({
        productId,
        variantId,
        quantity,
      }))
      .sort((a, b) => a.variantId.localeCompare(b.variantId)),
  );
  const form = useForm<OrderRecipient>({
    initialValues: { name: "", phone: "", address: "", note: "" },
    validate: {
      name: (value) =>
        value.trim().length >= 2 &&
        value.trim().length <= 100 &&
        !/\p{Cc}/u.test(value)
          ? null
          : "Nhập tên người nhận từ 2 đến 100 ký tự.",
      phone: (value) =>
        /^(?:0|\+84)[35789]\d{8}$/.test(phone(value))
          ? null
          : "Nhập số điện thoại Việt Nam hợp lệ.",
      address: (value) =>
        value.trim().length >= 10 && value.trim().length <= 500
          ? null
          : "Nhập địa chỉ đầy đủ từ 10 đến 500 ký tự (số nhà, đường, phường/xã, tỉnh/thành).",
      note: (value) =>
        value.trim().length <= 1000 ? null : "Ghi chú tối đa 1.000 ký tự.",
    },
  });
  const setValues = form.setValues;
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const raw = localStorage.getItem(ATTEMPT_STORAGE_KEY);
        if (raw) {
          const stored = restoreAttempt(raw);
          setAttempt(stored);
          setValues(stored.recipient);
        }
      } catch {
        setStorageError(true);
      }
      setHydrated(true);
    });
  }, [setValues]);
  const applyQuote = cart.applyQuote;
  useEffect(() => {
    if (
      !cart.ready ||
      !hydrated ||
      attempt ||
      storageError ||
      selectionKey === "[]"
    )
      return;
    const controller = new AbortController();
    let active = true;
    fetch("/api/cart/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal: controller.signal,
      body: JSON.stringify({ lines: JSON.parse(selectionKey) }),
    })
      .then(async (response) => {
        const body = await response.json();
        if (!active) return;
        if (!response.ok) {
          setResult({
            key: selectionKey,
            error: body.error?.message ?? "Chưa thể cập nhật báo giá.",
            issues: body.issues,
          });
          return;
        }
        setResult({ key: selectionKey, quote: body });
        applyQuote(body.lines);
      })
      .catch(() => {
        if (active)
          setResult({
            key: selectionKey,
            error: "Chưa thể tải báo giá. Vui lòng thử lại.",
          });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    cart.ready,
    hydrated,
    attempt,
    storageError,
    selectionKey,
    revision,
    applyQuote,
  ]);
  const current = result.key === selectionKey ? result : null;
  function clearAttempt() {
    localStorage.removeItem(ATTEMPT_STORAGE_KEY);
    setAttempt(null);
  }
  async function send(request: OrderRequest) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      // Persist the exact request and both independent capabilities before any write.
      localStorage.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify(request));
      setAttempt(request);
    } catch {
      setMessage(
        "Trình duyệt không lưu được lần đặt hàng. Vui lòng cho phép lưu trữ rồi thử lại.",
      );
      lock.current = false;
      setBusy(false);
      return;
    }
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      const body = await response.json();
      if (
        (response.status === 200 || response.status === 201) &&
        typeof body.code === "string" &&
        /^[A-Za-z0-9-]{1,80}$/.test(body.code)
      ) {
        // Retain the attempt until the receipt loads, so interrupted navigation stays recoverable.
        // Finish cart persistence before leaving; use current state if the cart changed in flight.
        flushSync(() => cart.completePurchase(request.lines));
        window.location.assign(
          "/orders/" +
            encodeURIComponent(body.code) +
            "#" +
            request.receiptSecret,
        );
        return;
      }
      if (
        response.status === 409 &&
        body.error?.code === "QUOTE_CHANGED" &&
        body.quote
      ) {
        clearAttempt();
        setResult({ key: selectionKey, quote: body.quote });
        applyQuote(body.quote.lines);
        setChanged(true);
        setMessage(
          "Giá, phí hoặc thời gian chuẩn bị đã thay đổi. Vui lòng xem và xác nhận báo giá mới trước khi đặt hàng.",
        );
      } else if (
        response.status >= 400 &&
        response.status < 500 &&
        body.error?.code !== "ATTEMPT_CONFLICT"
      ) {
        clearAttempt();
        setResult({
          key: selectionKey,
          issues: body.issues,
          error: body.error?.message ?? "Vui lòng kiểm tra thông tin đặt hàng.",
        });
        setMessage(
          body.error?.message ?? "Vui lòng kiểm tra thông tin đặt hàng.",
        );
      } else
        setMessage(
          "Chưa xác định được kết quả. Vui lòng gửi lại lần đặt hàng đã lưu để tránh tạo đơn trùng.",
        );
    } catch {
      setMessage(
        "Chưa nhận được phản hồi. Giỏ hàng vẫn được giữ. Vui lòng gửi lại lần đặt hàng đã lưu.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function submit(values: OrderRecipient) {
    if (!current?.quote || attempt || changed || busy) return;
    const recipient = {
      name: values.name.trim(),
      phone: phone(values.phone),
      address: values.address.trim(),
      note: values.note.trim(),
    };
    void send({
      lines: JSON.parse(selectionKey),
      recipient,
      acceptedFingerprint: current.quote.fingerprint,
      attemptKey: token(),
      receiptSecret: token(),
    });
  }
  if (!cart.ready || !hydrated)
    return <Text role="status">Đang tải thông tin đặt hàng…</Text>;
  return (
    <Stack gap="lg">
      <Title order={1}>Đặt hàng COD</Title>
      <Text>
        Thanh toán khi nhận hàng. Thêm vào giỏ không giữ hàng; cửa hàng kiểm tra
        lại trước khi nhận đơn.
      </Text>
      {cart.notice && <Alert color="yellow">{cart.notice}</Alert>}
      {message && (
        <Alert role="alert" color="yellow">
          {message}
        </Alert>
      )}
      {storageError ? (
        <Alert color="red" role="alert">
          Không đọc được dữ liệu lần đặt hàng đã lưu. Vui lòng kiểm tra quyền
          lưu trữ hoặc liên hệ cửa hàng trước khi đặt lại.
        </Alert>
      ) : attempt ? (
        <>
          <Alert color="yellow" role="status">
            Có lần đặt hàng chưa xác định kết quả. Gửi lại thông tin đã lưu để
            nhận đúng đơn, kể cả khi bạn đã sửa giỏ hàng.
          </Alert>
          <Card withBorder>
            <Stack gap="xs">
              <Text fw={600}>Người nhận của lần đặt hàng đã lưu</Text>
              <Text>{attempt.recipient.name}</Text>
              <Text>{attempt.recipient.phone}</Text>
              <Text>{attempt.recipient.address}</Text>
              {attempt.lines.map((line) => (
                <Text key={line.variantId}>
                  Số lượng đã lưu: {line.quantity}
                </Text>
              ))}
            </Stack>
          </Card>
          <Button loading={busy} onClick={() => void send(attempt)}>
            Gửi lại lần đặt hàng đã lưu
          </Button>
        </>
      ) : !cart.lines.length ? (
        <Text>Giỏ hàng đang trống.</Text>
      ) : (
        <>
          {current?.quote ? (
            <OrderSummary quote={current.quote} />
          ) : current?.error ? (
            <Alert color="red" role="alert">
              {current.error}
            </Alert>
          ) : (
            <Text role="status">Đang cập nhật báo giá…</Text>
          )}
          {current?.issues?.map((issue) => (
            <Alert color="red" role="alert" key={issue.variantId}>
              {issue.message}
            </Alert>
          ))}
          {changed && (
            <Button
              color="orange"
              onClick={() => {
                setChanged(false);
                setMessage("");
              }}
            >
              Tôi xác nhận báo giá mới
            </Button>
          )}
          {!current?.quote && (
            <Button
              variant="light"
              onClick={() => {
                setResult({ key: "" });
                setRevision((v) => v + 1);
              }}
            >
              Thử lại báo giá
            </Button>
          )}
          <form noValidate onSubmit={(event) => form.onSubmit(submit)(event)}>
            <Stack>
              <TextInput
                required
                label="Tên người nhận"
                autoComplete="shipping name"
                maxLength={100}
                {...form.getInputProps("name")}
                disabled={busy}
              />
              <TextInput
                required
                label="Số điện thoại"
                type="tel"
                autoComplete="shipping tel"
                maxLength={30}
                {...form.getInputProps("phone")}
                disabled={busy}
              />
              <Textarea
                required
                label="Địa chỉ đầy đủ"
                description="Số nhà, đường, phường/xã, tỉnh/thành phố"
                autoComplete="shipping street-address"
                maxLength={500}
                minRows={3}
                {...form.getInputProps("address")}
                disabled={busy}
              />
              <Textarea
                label="Ghi chú"
                maxLength={1000}
                minRows={2}
                {...form.getInputProps("note")}
                disabled={busy}
              />
              <Button
                type="submit"
                loading={busy}
                disabled={!current?.quote || changed}
              >
                Đặt hàng COD
              </Button>
            </Stack>
          </form>
        </>
      )}
      <Link href="/cart">Quay lại giỏ hàng</Link>
    </Stack>
  );
}
