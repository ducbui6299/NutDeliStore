"use client";
import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
} from "react";
import { Alert, Button, Group, Modal, Stack, Text, Title } from "@mantine/core";
import { TableVirtuoso } from "react-virtuoso";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  AdminOrder,
  AdminOrderSummary,
  OrderStatus,
  Page,
} from "@nutdeli/contracts";
import { useAdminSession } from "../../admin-frame";
import {
  catalogRequest,
  mutationHeaders,
  useCatalogResource,
} from "../../catalog/client";
import { ListControls } from "../../catalog/list-controls";
import { OrderSummary, money } from "../../../checkout/order-summary";
import styles from "./orders.module.css";
const statuses: Record<OrderStatus, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  shipping: "Đang giao",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
  returned: "Đã hoàn hàng",
};
const steps = {
  pending: { status: "confirmed", label: "Xác nhận đơn" },
  confirmed: { status: "shipping", label: "Bắt đầu giao hàng" },
  shipping: { status: "completed", label: "Hoàn tất và đã thu COD" },
} as const;
const VirtualTable = forwardRef<
  HTMLTableElement,
  ComponentPropsWithoutRef<"table">
>(function VirtualTable(props, ref) {
  return (
    <table
      {...props}
      ref={ref}
      className={styles.table}
      aria-label="Đơn hàng"
    />
  );
});
const VirtualScroller = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<"div">
>(function VirtualScroller(props, ref) {
  return (
    <div
      {...props}
      ref={ref}
      tabIndex={0}
      role="region"
      aria-label="Bảng đơn hàng có thể cuộn"
    />
  );
});
const tableComponents = { Table: VirtualTable, Scroller: VirtualScroller };
function Header() {
  return (
    <tr>
      <th scope="col">Mã đơn · Thời gian</th>
      <th scope="col">Người nhận · Tổng tiền</th>
      <th scope="col">Trạng thái · Thao tác</th>
    </tr>
  );
}
export function Orders() {
  const params = useSearchParams(),
    pathname = usePathname(),
    router = useRouter();
  const key = params.toString();
  const session = useAdminSession();
  const [version, setVersion] = useState(0),
    [detailVersion, setDetailVersion] = useState(0);
  const [selected, setSelected] = useState<{ id: string; key: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const actions = useRef(new Map<string, HTMLButtonElement>()),
    results = useRef<HTMLDivElement>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const restoreAfterLoad = useRef(false);
  const active = selected?.key === key ? selected : null;
  const list = useCatalogResource<Page<AdminOrderSummary>>(
    "/orders?" + key,
    version,
  );
  const detail = useCatalogResource<AdminOrder>(
    active ? "/orders/" + active.id : null,
    detailVersion,
  );
  useEffect(() => {
    if (list.data && restoreAfterLoad.current && !active) {
      restoreAfterLoad.current = false;
      (focusId
        ? actions.current.get(focusId) || results.current
        : results.current
      )?.focus();
    }
  }, [list.data, active, focusId]);
  function restoreFocus() {
    restoreAfterLoad.current = false;
    (focusId
      ? actions.current.get(focusId) || results.current
      : results.current
    )?.focus();
  }
  function navigate(changes: Record<string, string>) {
    setSelected(null);
    setError("");
    setFocusId(null);
    restoreAfterLoad.current = true;
    const next = new URLSearchParams(params.toString());
    for (const [name, value] of Object.entries(changes)) next.set(name, value);
    router.push(pathname + "?" + next, { scroll: false });
  }
  async function advance(order: AdminOrder) {
    if (busy || !(order.status in steps)) return;
    const step = steps[order.status as keyof typeof steps];
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await catalogRequest("/orders/" + order.id + "/status", {
        method: "PATCH",
        headers: mutationHeaders(session.csrfToken),
        body: JSON.stringify({
          expectedStatus: order.status,
          status: step.status,
        }),
      });
      setNotice("Đã cập nhật trạng thái đơn hàng.");
      restoreAfterLoad.current = true;
      setVersion((value) => value + 1);
      setDetailVersion((value) => value + 1);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Chưa thể cập nhật đơn hàng.",
      );
    } finally {
      setBusy(false);
    }
  }
  function row(item: AdminOrderSummary) {
    return (
      <>
        <td>
          <Text size="sm" fw={600}>
            {item.code}
          </Text>
          <Text size="xs">
            {new Date(item.createdAt).toLocaleString("vi-VN")}
          </Text>
        </td>
        <td>
          <Text size="sm">{item.recipientName}</Text>
          <Text size="sm">{money(item.grandTotal)}</Text>
        </td>
        <td>
          <Text size="sm">{statuses[item.status]}</Text>
          <Button
            size="xs"
            variant="light"
            aria-label={"Xem " + item.code}
            ref={(node) => {
              if (node) {
                actions.current.set(item.id, node);
                if (
                  restoreAfterLoad.current &&
                  focusId === item.id &&
                  !active
                ) {
                  restoreAfterLoad.current = false;
                  node.focus();
                }
              } else actions.current.delete(item.id);
            }}
            onClick={() => {
              setFocusId(item.id);
              setError("");
              setNotice("");
              setSelected({ id: item.id, key });
            }}
          >
            Xem
          </Button>
        </td>
      </>
    );
  }
  return (
    <Stack>
      <Title order={1}>Đơn hàng</Title>
      {notice && !active && (
        <Alert role="status" color="green">
          {notice}
        </Alert>
      )}
      {list.loading && <Text role="status">Đang tải đơn hàng…</Text>}
      {list.error && (
        <Alert role="alert" color="red">
          {list.error}
          <Button
            variant="subtle"
            onClick={() => setVersion((value) => value + 1)}
          >
            Thử lại
          </Button>
        </Alert>
      )}
      <div
        ref={results}
        className={styles.results}
        tabIndex={-1}
        role="region"
        aria-label="Danh sách đơn hàng"
        aria-busy={list.loading}
      >
        {list.data &&
          (list.data.items.length > 20 ? (
            <TableVirtuoso
              key={key + ":" + version}
              style={{ height: 440 }}
              data={list.data.items}
              initialTopMostItemIndex={Math.max(
                0,
                list.data.items.findIndex((item) => item.id === focusId),
              )}
              computeItemKey={(_index, item) => item.id}
              components={tableComponents}
              fixedHeaderContent={Header}
              itemContent={(_index, item) => row(item)}
            />
          ) : list.data.items.length ? (
            <table className={styles.table} aria-label="Đơn hàng">
              <thead>
                <Header />
              </thead>
              <tbody>
                {list.data.items.map((item) => (
                  <tr key={item.id}>{row(item)}</tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Text p="md">Chưa có đơn hàng.</Text>
          ))}
      </div>
      {list.data && (
        <ListControls
          {...list.data}
          onPage={(page) => navigate({ page: String(page) })}
          onLimit={(limit) => navigate({ limit, page: "1" })}
        />
      )}
      <Modal
        opened={!!active}
        onClose={() => {
          if (!busy) setSelected(null);
        }}
        title="Chi tiết đơn hàng"
        size="lg"
        closeButtonProps={{ "aria-label": "Đóng", disabled: busy }}
        closeOnEscape={!busy}
        closeOnClickOutside={!busy}
        returnFocus={false}
        onExitTransitionEnd={restoreFocus}
      >
        {detail.loading && <Text role="status">Đang tải chi tiết…</Text>}
        {detail.error && (
          <Alert role="alert" color="red">
            {detail.error}
            <Button onClick={() => setDetailVersion((value) => value + 1)}>
              Tải lại đơn hàng
            </Button>
          </Alert>
        )}
        {detail.data && (
          <Stack>
            <Text fw={700}>{detail.data.code}</Text>
            <Text>
              {new Date(detail.data.createdAt).toLocaleString("vi-VN")}
            </Text>
            <Text fw={600}>{statuses[detail.data.status]}</Text>
            <Text>
              {detail.data.status === "completed"
                ? "Giao thành công · Đã thu COD"
                : "Thanh toán COD khi nhận hàng"}
            </Text>
            <Text>{detail.data.recipient.name}</Text>
            <Text>{detail.data.recipient.phone}</Text>
            <Text style={{ whiteSpace: "pre-wrap" }}>
              {detail.data.recipient.address}
            </Text>
            {detail.data.recipient.note && (
              <Text style={{ whiteSpace: "pre-wrap" }}>
                Ghi chú: {detail.data.recipient.note}
              </Text>
            )}
            <OrderSummary quote={detail.data} receipt />
            {notice && (
              <Alert role="status" color="green">
                {notice}
              </Alert>
            )}
            {error && (
              <Alert role="alert" color="red">
                {error}
                <Button
                  variant="subtle"
                  onClick={() => {
                    setError("");
                    setDetailVersion((value) => value + 1);
                  }}
                >
                  Tải lại đơn hàng
                </Button>
              </Alert>
            )}
            {detail.data.status in steps && (
              <Group>
                <Button loading={busy} onClick={() => advance(detail.data!)}>
                  {steps[detail.data.status as keyof typeof steps].label}
                </Button>
              </Group>
            )}
          </Stack>
        )}
      </Modal>
    </Stack>
  );
}
