"use client";
import { useState } from "react";
import { useForm } from "@mantine/form";
import {
  Alert,
  Button,
  Group,
  NativeSelect,
  Paper,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import {
  VARIANT_LIMITS,
  type AdminProduct,
  type ProductVariant,
} from "@nutdeli/contracts";
import { useAdminSession } from "../../admin-frame";
import { catalogRequest, mutationHeaders } from "../../catalog/client";
function validInteger(value: string, max: number) {
  return (
    value.trim() !== "" &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) >= 0 &&
    Number(value) <= max
  );
}
export function VariantEditor({
  product,
  onChanged,
}: {
  product: AdminProduct;
  onChanged: (item: AdminProduct) => void;
}) {
  const session = useAdminSession();
  const [editing, setEditing] = useState<ProductVariant | null | undefined>();
  const [revision, setRevision] = useState(product.revision);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const form = useForm({
    initialValues: {
      label: "",
      price: "",
      active: true,
      mode: "in-stock",
      stock: "0",
      preparationEstimate: "",
    },
    validate: {
      label: (value) =>
        !value.trim() || value.length > 160
          ? "Nhập nhãn quy cách (tối đa 160 ký tự)."
          : null,
      price: (value) =>
        !validInteger(value, VARIANT_LIMITS.price)
          ? "Giá phải là số nguyên từ 0 đến 1.000.000.000 VND."
          : null,
      stock: (value, values) =>
        values.mode === "in-stock" &&
        !(editing && value === "") &&
        !validInteger(value, VARIANT_LIMITS.stock)
          ? "Tồn kho phải là số nguyên từ 0 đến 1.000.000."
          : null,
      preparationEstimate: (value, values) =>
        values.mode === "pre-order" && (!value.trim() || value.length > 240)
          ? "Nhập thời gian chuẩn bị (tối đa 240 ký tự)."
          : null,
    },
  });
  function begin(variant: ProductVariant | null) {
    setEditing(variant);
    setRevision(product.revision);
    setError("");
    setNotice("");
    form.clearErrors();
    form.setValues({
      label: variant?.label ?? "",
      price: variant ? String(variant.price) : "",
      active: variant?.active ?? true,
      mode: variant?.mode ?? "in-stock",
      stock: variant
        ? variant.mode === "in-stock"
          ? String(variant.stock)
          : ""
        : "0",
      preparationEstimate:
        variant?.mode === "pre-order" ? variant.preparationEstimate : "",
    });
  }
  async function save(
    body: Record<string, unknown>,
    target?: string,
    expected = product.revision,
  ) {
    if (pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const result = await catalogRequest<AdminProduct>(
        "/products/" + product.id + "/variants" + (target ? "/" + target : ""),
        {
          method: target ? "PATCH" : "POST",
          headers: mutationHeaders(session.csrfToken),
          body: JSON.stringify({ revision: expected, ...body }),
        },
      );
      onChanged(result);
      setEditing(undefined);
      setNotice("Đã lưu quy cách.");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Chưa thể lưu quy cách.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <Stack mt="xl" component="section" aria-label="Quy cách bán">
      <Title order={3}>Quy cách bán</Title>
      <Text size="sm" c="dimmed">
        Xem trước các lựa chọn shop cung cấp. Quy cách ẩn vẫn được giữ để xử lý
        lịch sử đơn.
      </Text>
      <Text>
        Giá từ:{" "}
        {product.priceFrom === null
          ? "Chưa có quy cách đang bán"
          : product.priceFrom.toLocaleString("vi-VN") + " VND"}
      </Text>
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
            disabled={pending}
            onClick={async () => {
              setPending(true);
              try {
                onChanged(
                  await catalogRequest<AdminProduct>("/products/" + product.id),
                );
                setEditing(undefined);
                setError("");
                setNotice("Đã tải lại quy cách.");
              } catch {
                setError("Chưa thể tải lại quy cách. Vui lòng thử lại.");
              } finally {
                setPending(false);
              }
            }}
          >
            Tải lại quy cách
          </Button>
        </Alert>
      )}
      {product.variants.length === 0 && <Text>Chưa có quy cách bán.</Text>}
      {product.variants.map((variant) => (
        <Paper withBorder p="sm" key={variant.id}>
          <Stack gap="xs">
            <Text fw={600}>
              {variant.label} · {variant.price.toLocaleString("vi-VN")} VND
            </Text>
            <Text size="sm">
              {variant.mode === "in-stock"
                ? "Hàng có sẵn · " +
                  (variant.stock > 0 ? "Tồn kho: " + variant.stock : "Hết hàng")
                : "Hàng đặt trước · Chuẩn bị: " + variant.preparationEstimate}
            </Text>
            {!variant.active && <Text size="sm">Đã ẩn · Không khả dụng</Text>}
            <Group gap="xs">
              <Button
                variant="light"
                size="xs"
                disabled={pending}
                aria-label={"Sửa quy cách " + variant.label}
                onClick={() => begin(variant)}
              >
                Sửa
              </Button>
              <Button
                variant="subtle"
                size="xs"
                disabled={pending}
                aria-label={
                  (variant.active ? "Ẩn" : "Hiện") +
                  " quy cách " +
                  variant.label
                }
                onClick={() =>
                  save(
                    {
                      label: variant.label,
                      price: variant.price,
                      active: !variant.active,
                      mode: variant.mode,
                      ...(variant.mode === "in-stock"
                        ? {}
                        : { preparationEstimate: variant.preparationEstimate }),
                    },
                    variant.id,
                  )
                }
              >
                {variant.active ? "Ẩn" : "Hiện"}
              </Button>
            </Group>
          </Stack>
        </Paper>
      ))}
      {editing === undefined ? (
        <Button
          variant="light"
          disabled={pending || product.variants.length >= VARIANT_LIMITS.count}
          onClick={() => begin(null)}
        >
          Thêm quy cách
        </Button>
      ) : (
        <form
          noValidate
          onSubmit={form.onSubmit((values) =>
            save(
              {
                label: values.label,
                price: Number(values.price),
                active: values.active,
                mode: values.mode,
                ...(values.mode === "in-stock"
                  ? values.stock === ""
                    ? {}
                    : { stock: Number(values.stock) }
                  : { preparationEstimate: values.preparationEstimate }),
              },
              editing?.id,
              revision,
            ),
          )}
        >
          <Stack>
            <TextInput
              label="Nhãn quy cách"
              withAsterisk
              disabled={pending}
              {...form.getInputProps("label")}
            />
            <TextInput
              label="Giá VND"
              withAsterisk
              type="number"
              inputMode="numeric"
              disabled={pending}
              {...form.getInputProps("price")}
            />
            <NativeSelect
              label="Chế độ bán"
              data={[
                { value: "in-stock", label: "Hàng có sẵn" },
                { value: "pre-order", label: "Hàng đặt trước" },
              ]}
              disabled={pending}
              {...form.getInputProps("mode")}
            />
            {form.values.mode === "in-stock" ? (
              <TextInput
                label="Tồn kho"
                type="number"
                inputMode="numeric"
                description={
                  editing
                    ? "Để trống để giữ số tồn hiện có, kể cả khi chuyển lại từ đặt trước."
                    : undefined
                }
                disabled={pending}
                {...form.getInputProps("stock")}
              />
            ) : (
              <TextInput
                label="Thời gian chuẩn bị dự kiến"
                withAsterisk
                disabled={pending}
                {...form.getInputProps("preparationEstimate")}
              />
            )}
            <Switch
              label="Đang bán"
              disabled={pending}
              {...form.getInputProps("active", { type: "checkbox" })}
            />
            <Group>
              <Button type="submit" loading={pending}>
                Lưu quy cách
              </Button>
              <Button
                variant="subtle"
                disabled={pending}
                onClick={() => setEditing(undefined)}
              >
                Hủy sửa quy cách
              </Button>
            </Group>
          </Stack>
        </form>
      )}
    </Stack>
  );
}
