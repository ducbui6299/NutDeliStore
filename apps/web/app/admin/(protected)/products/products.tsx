"use client";
import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
} from "react";
import {
  Alert,
  Button,
  Group,
  Modal,
  NativeSelect,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { TableVirtuoso } from "react-virtuoso";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  AdminProduct,
  AdminProductSummary,
  Page,
} from "@nutdeli/contracts";
import { useAdminSession } from "../../admin-frame";
import {
  catalogRequest,
  mutationHeaders,
  useCatalogResource,
} from "../../catalog/client";
import { ListControls } from "../../catalog/list-controls";
import { ProductEditor } from "./product-editor";
import styles from "./products.module.css";
const VirtualTable = forwardRef<
  HTMLTableElement,
  ComponentPropsWithoutRef<"table">
>(function VirtualTable(props, ref) {
  return (
    <table
      {...props}
      ref={ref}
      className={styles.table}
      aria-label="Sản phẩm"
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
      aria-label="Bảng sản phẩm có thể cuộn"
    />
  );
});
const tableComponents = { Table: VirtualTable, Scroller: VirtualScroller };
function TableHeader() {
  return (
    <tr>
      <th scope="col">Tên sản phẩm</th>
      <th scope="col">Trạng thái</th>
      <th scope="col">Thao tác</th>
    </tr>
  );
}
export function Products() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const session = useAdminSession();
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<AdminProduct | null | undefined>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const result = useCatalogResource<Page<AdminProductSummary>>(
    "/products?" + params.toString(),
    version,
  );
  const actions = useRef(new Map<string, HTMLButtonElement>());
  const resultsRef = useRef<HTMLDivElement>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const restoreAfterLoad = useRef(false);
  const editSequence = useRef(0);
  function restoreFocus() {
    const target = focusId ? actions.current.get(focusId) : undefined;
    (target || resultsRef.current)?.focus();
  }
  useEffect(() => {
    if (
      result.data &&
      restoreAfterLoad.current &&
      (result.data.items.length <= 20 ||
        !result.data.items.some((item) => item.id === focusId))
    ) {
      restoreAfterLoad.current = false;
      const target = focusId ? actions.current.get(focusId) : undefined;
      (target || resultsRef.current)?.focus();
    }
  }, [result.data, focusId]);
  function navigate(changes: Record<string, string>) {
    editSequence.current++;
    setPendingId(null);
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.push(pathname + "?" + next, { scroll: false });
  }
  async function edit(item: AdminProductSummary) {
    const sequence = ++editSequence.current;
    setFocusId(item.id);
    setError("");
    setPendingId(item.id);
    try {
      const detail = await catalogRequest<AdminProduct>("/products/" + item.id);
      if (sequence === editSequence.current) setEditing(detail);
    } catch (error) {
      if (sequence === editSequence.current)
        setError(
          error instanceof Error ? error.message : "Chưa thể tải sản phẩm.",
        );
    } finally {
      if (sequence === editSequence.current) setPendingId(null);
    }
  }
  async function visibility(item: AdminProductSummary) {
    if (pendingId) return;
    setFocusId(item.id);
    setPendingId(item.id);
    setError("");
    setNotice("");
    try {
      await catalogRequest("/products/" + item.id, {
        method: "PATCH",
        headers: mutationHeaders(session.csrfToken),
        body: JSON.stringify({
          status: item.status === "hidden" ? "draft" : "hidden",
        }),
      });
      setNotice(
        item.status === "hidden"
          ? "Đã chuyển sản phẩm sang nháp."
          : "Đã ẩn sản phẩm; dữ liệu vẫn được giữ lại.",
      );
      restoreAfterLoad.current = true;
      setVersion((value) => value + 1);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Chưa thể lưu sản phẩm.",
      );
    } finally {
      setPendingId(null);
    }
  }
  function row(item: AdminProductSummary) {
    return (
      <>
        <td className={styles.name} title={item.name}>
          {item.name}
        </td>
        <td>
          {item.status === "published"
            ? "Công khai"
            : item.status === "hidden"
              ? "Đã ẩn"
              : "Nháp"}
        </td>
        <td>
          <Group gap="xs" wrap="wrap">
            <Button
              ref={(node) => {
                if (node) {
                  actions.current.set(item.id, node);
                  // Virtual rows mount after the list effect; restore the matching ID here.
                  if (restoreAfterLoad.current && item.id === focusId) {
                    restoreAfterLoad.current = false;
                    node.focus();
                  }
                } else actions.current.delete(item.id);
              }}
              size="xs"
              variant="light"
              aria-label={"Sửa " + item.name}
              disabled={pendingId !== null}
              onClick={() => edit(item)}
            >
              Sửa
            </Button>
            <Button
              size="xs"
              variant="subtle"
              color={item.status === "hidden" ? "green" : "red"}
              aria-label={
                (item.status === "hidden" ? "Chuyển sang nháp " : "Ẩn ") +
                item.name
              }
              disabled={pendingId !== null}
              onClick={() => visibility(item)}
            >
              {item.status === "hidden" ? "Chuyển sang nháp" : "Ẩn"}
            </Button>
          </Group>
        </td>
      </>
    );
  }
  return (
    <Stack>
      <Group justify="space-between">
        <Title order={1}>Sản phẩm</Title>
        <Button
          onClick={() => {
            editSequence.current++;
            setPendingId(null);
            setFocusId(null);
            setNotice("");
            setEditing(null);
          }}
        >
          Thêm sản phẩm nháp
        </Button>
      </Group>
      {notice && (
        <Alert role="status" color="green">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert role="alert" color="red">
          {error}
        </Alert>
      )}
      <Paper withBorder p="md">
        <form
          key={params.toString()}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            navigate({
              q: String(form.get("q") || ""),
              status: String(form.get("status") || ""),
              sort: String(form.get("sort") || "newest"),
              page: "1",
            });
          }}
        >
          <Group align="end" wrap="wrap">
            <TextInput
              name="q"
              label="Tìm tên sản phẩm"
              defaultValue={params.get("q") || ""}
              maxLength={160}
            />
            <NativeSelect
              name="status"
              label="Trạng thái"
              defaultValue={params.get("status") || ""}
              data={[
                { value: "", label: "Tất cả" },
                { value: "draft", label: "Nháp" },
                { value: "published", label: "Công khai" },
                { value: "hidden", label: "Đã ẩn" },
              ]}
            />
            <NativeSelect
              name="sort"
              label="Sắp xếp"
              defaultValue={params.get("sort") || "newest"}
              data={[
                { value: "newest", label: "Mới nhất" },
                { value: "name-asc", label: "Tên A–Z" },
                { value: "name-desc", label: "Tên Z–A" },
              ]}
            />
            <Button type="submit">Áp dụng</Button>
            <Button variant="subtle" onClick={() => router.push(pathname)}>
              Xóa điều kiện
            </Button>
          </Group>
        </form>
      </Paper>
      {result.loading && <Text role="status">Đang tải sản phẩm…</Text>}
      {result.error && (
        <Alert role="alert" color="red">
          {result.error}
          <Button
            variant="subtle"
            onClick={() => setVersion((value) => value + 1)}
          >
            Thử lại
          </Button>
        </Alert>
      )}
      <div
        ref={resultsRef}
        className={styles.results}
        tabIndex={-1}
        role="region"
        aria-label="Danh sách sản phẩm"
        aria-busy={result.loading}
      >
        {result.data &&
          (result.data.items.length > 20 ? (
            <TableVirtuoso
              key={params.toString()}
              style={{ height: 440 }}
              data={result.data.items}
              initialTopMostItemIndex={Math.max(
                0,
                result.data.items.findIndex((item) => item.id === focusId),
              )}
              computeItemKey={(_index, item) => item.id}
              components={tableComponents}
              fixedHeaderContent={TableHeader}
              itemContent={(_index, item) => row(item)}
            />
          ) : result.data.items.length ? (
            <table className={styles.table} aria-label="Sản phẩm">
              <thead>
                <TableHeader />
              </thead>
              <tbody>
                {result.data.items.map((item) => (
                  <tr key={item.id}>{row(item)}</tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Text p="md">Chưa có sản phẩm phù hợp.</Text>
          ))}
      </div>
      {result.data && (
        <ListControls
          {...result.data}
          onPage={(page) => navigate({ page: String(page) })}
          onLimit={(limit) => navigate({ limit, page: "1" })}
        />
      )}
      <Modal
        opened={editing !== undefined}
        onClose={() => setEditing(undefined)}
        title={editing ? "Sửa sản phẩm" : "Thêm sản phẩm nháp"}
        size="lg"
        closeButtonProps={{ "aria-label": "Đóng" }}
        returnFocus={false}
        onExitTransitionEnd={restoreFocus}
      >
        {editing !== undefined && (
          <ProductEditor
            key={editing?.id || "new"}
            item={editing}
            onSaved={() => {
              setEditing(undefined);
              setNotice("Đã lưu sản phẩm.");
              restoreAfterLoad.current = true;
              setVersion((value) => value + 1);
            }}
          />
        )}
      </Modal>
    </Stack>
  );
}
