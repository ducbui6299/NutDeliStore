"use client";
import { useState } from "react";
import { useForm } from "@mantine/form";
import {
  Alert,
  Button,
  Group,
  Modal,
  Paper,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Category, Page } from "@nutdeli/contracts";
import { useAdminSession } from "../../admin-frame";
import {
  catalogRequest,
  mutationHeaders,
  useCatalogResource,
} from "../../catalog/client";
import { ListControls } from "../../catalog/list-controls";
export function Categories() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Category | null | undefined>();
  const [notice, setNotice] = useState("");
  const result = useCatalogResource<Page<Category>>(
    "/categories?" + params.toString(),
    version,
  );
  function navigate(changes: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.push(pathname + "?" + next, { scroll: false });
  }
  return (
    <Stack>
      <Group justify="space-between">
        <Title order={1}>Danh mục</Title>
        <Button
          onClick={() => {
            setNotice("");
            setEditing(null);
          }}
        >
          Thêm danh mục
        </Button>
      </Group>
      {notice && (
        <Alert role="status" color="green">
          {notice}
        </Alert>
      )}
      <Paper withBorder p="md">
        <form
          key={params.toString()}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            navigate({ q: String(form.get("q") || ""), page: "1" });
          }}
        >
          <Group align="end">
            <TextInput
              label="Tìm theo tên danh mục"
              name="q"
              defaultValue={params.get("q") || ""}
              maxLength={160}
            />
            <Button type="submit">Tìm danh mục</Button>
            <Button variant="subtle" onClick={() => router.push(pathname)}>
              Xóa điều kiện
            </Button>
          </Group>
        </form>
      </Paper>
      {result.loading && <Text role="status">Đang tải danh mục…</Text>}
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
      {result.data && (
        <>
          {result.data.items.length ? (
            <Table.ScrollContainer minWidth={300}>
              <Table withTableBorder>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Tên danh mục</Table.Th>
                    <Table.Th>Thao tác</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {result.data.items.map((item) => (
                    <Table.Tr key={item.id}>
                      <Table.Td>{item.name}</Table.Td>
                      <Table.Td>
                        <Button
                          size="xs"
                          variant="light"
                          aria-label={"Sửa " + item.name}
                          onClick={() => setEditing(item)}
                        >
                          Sửa
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          ) : (
            <Text>Chưa có danh mục phù hợp.</Text>
          )}
          <ListControls
            {...result.data}
            onPage={(page) => navigate({ page: String(page) })}
            onLimit={(limit) => navigate({ limit, page: "1" })}
          />
        </>
      )}
      <Modal
        closeButtonProps={{ "aria-label": "Đóng" }}
        opened={editing !== undefined}
        onClose={() => setEditing(undefined)}
        title={editing ? "Sửa danh mục" : "Thêm danh mục"}
      >
        {editing !== undefined && (
          <CategoryEditor
            key={editing?.id || "new"}
            item={editing}
            onSaved={() => {
              setEditing(undefined);
              setNotice("Đã lưu danh mục.");
              setVersion((value) => value + 1);
            }}
          />
        )}
      </Modal>
    </Stack>
  );
}
function CategoryEditor({
  item,
  onSaved,
}: {
  item: Category | null;
  onSaved: () => void;
}) {
  const session = useAdminSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const form = useForm({
    initialValues: { name: item?.name || "" },
    validate: {
      name: (value) =>
        !value.trim() || value.length > 100
          ? "Nhập tên danh mục (tối đa 100 ký tự)."
          : null,
    },
  });
  return (
    <form
      noValidate
      onSubmit={form.onSubmit(async (values) => {
        if (pending) return;
        setPending(true);
        setError("");
        try {
          await catalogRequest("/categories" + (item ? "/" + item.id : ""), {
            method: item ? "PATCH" : "POST",
            headers: mutationHeaders(session.csrfToken),
            body: JSON.stringify(values),
          });
          onSaved();
        } catch (error) {
          setError(
            error instanceof Error ? error.message : "Chưa thể lưu danh mục.",
          );
        } finally {
          setPending(false);
        }
      })}
    >
      <Stack>
        <TextInput
          label="Tên danh mục"
          withAsterisk
          disabled={pending}
          {...form.getInputProps("name")}
          data-autofocus
        />
        {error && (
          <Alert role="alert" color="red">
            {error}
          </Alert>
        )}
        <Button type="submit" loading={pending}>
          Lưu danh mục
        </Button>
      </Stack>
    </form>
  );
}
