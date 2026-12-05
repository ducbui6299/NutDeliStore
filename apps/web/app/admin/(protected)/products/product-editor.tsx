"use client";
import { useState } from "react";
import { useForm } from "@mantine/form";
import { Alert, Button, Stack, Text, Textarea, TextInput } from "@mantine/core";
import type { AdminProduct } from "@nutdeli/contracts";
import { useAdminSession } from "../../admin-frame";
import { CategoryPicker } from "../../catalog/category-picker";
import { catalogRequest, mutationHeaders } from "../../catalog/client";
import { VariantEditor } from "./variant-editor";
import { GalleryEditor } from "./gallery-editor";
export function ProductEditor({
  item,
  onSaved,
}: {
  item: AdminProduct | null;
  onSaved: () => void;
}) {
  const session = useAdminSession();
  const [product, setProduct] = useState(item);
  const [pending, setPending] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [publishNotice, setPublishNotice] = useState("");
  const [error, setError] = useState("");
  const form = useForm({
    initialValues: {
      name: item?.name || "",
      description: item?.description || "",
      categoryId: item?.categoryId || "",
    },
    validate: {
      name: (value) =>
        !value.trim() || value.length > 160
          ? "Nhập tên sản phẩm (tối đa 160 ký tự)."
          : null,
      description: (value) =>
        value.length > 10000 ? "Mô tả tối đa 10.000 ký tự." : null,
      categoryId: (value) => (!value ? "Vui lòng chọn danh mục." : null),
    },
  });
  return (
    <Stack>
      <form
        noValidate
        onSubmit={form.onSubmit(async (values) => {
          if (pending) return;
          setPending(true);
          setError("");
          try {
            await catalogRequest("/products" + (item ? "/" + item.id : ""), {
              method: item ? "PATCH" : "POST",
              headers: mutationHeaders(session.csrfToken),
              body: JSON.stringify(values),
            });
            onSaved();
          } catch (error) {
            setError(
              error instanceof Error ? error.message : "Chưa thể lưu sản phẩm.",
            );
          } finally {
            setPending(false);
          }
        })}
      >
        <Stack>
          <Text size="sm" c="dimmed">
            Sản phẩm mới được lưu nháp. Bổ sung quy cách và ảnh trước khi công
            khai ở bước sau.
          </Text>
          <TextInput
            label="Tên sản phẩm"
            withAsterisk
            disabled={pending}
            {...form.getInputProps("name")}
            data-autofocus
          />
          <Textarea
            label="Mô tả sản phẩm"
            description="Văn bản nhiều dòng: thành phần, khối lượng, bảo quản và thông tin liên quan."
            minRows={5}
            autosize
            maxRows={12}
            disabled={pending}
            {...form.getInputProps("description")}
          />
          <fieldset
            disabled={pending}
            style={{ border: 0, padding: 0, margin: 0 }}
          >
            <CategoryPicker
              value={form.values.categoryId}
              onChange={(value) => form.setFieldValue("categoryId", value)}
              error={
                typeof form.errors.categoryId === "string"
                  ? form.errors.categoryId
                  : undefined
              }
            />
          </fieldset>
          {error && (
            <Alert role="alert" color="red">
              {error}
            </Alert>
          )}
          <Button type="submit" loading={pending}>
            Lưu sản phẩm
          </Button>
        </Stack>
      </form>
      {product && (
        <Stack>
          <Text size="sm">
            Trạng thái:{" "}
            {product.status === "published"
              ? "Đang công khai"
              : product.status === "hidden"
                ? "Đã ẩn"
                : "Nháp"}
            . Lưu nội dung trước khi công khai.
          </Text>
          {product.status !== "published" && (
            <Button
              variant="light"
              loading={publishing}
              onClick={async () => {
                setPublishing(true);
                setPublishError("");
                setPublishNotice("");
                try {
                  const saved = await catalogRequest<AdminProduct>(
                    "/products/" + product.id + "/publish",
                    {
                      method: "POST",
                      headers: mutationHeaders(session.csrfToken),
                      body: JSON.stringify({ revision: product.revision }),
                    },
                  );
                  setProduct(saved);
                  setPublishNotice("Đã công khai sản phẩm.");
                } catch (error) {
                  setPublishError(
                    error instanceof Error
                      ? error.message
                      : "Chưa thể công khai sản phẩm.",
                  );
                } finally {
                  setPublishing(false);
                }
              }}
            >
              Công khai sản phẩm
            </Button>
          )}
          {publishNotice && (
            <Text role="status" c="green.8">
              {publishNotice}
            </Text>
          )}
          {publishError && (
            <Alert role="alert" color="red">
              {publishError}
              <Button
                display="block"
                mt="sm"
                variant="subtle"
                onClick={async () => {
                  try {
                    setProduct(
                      await catalogRequest<AdminProduct>(
                        "/products/" + product.id,
                      ),
                    );
                    setPublishError("");
                  } catch {
                    setPublishError("Chưa thể tải lại sản phẩm.");
                  }
                }}
              >
                Tải lại sản phẩm
              </Button>
            </Alert>
          )}
        </Stack>
      )}
      {product && <VariantEditor product={product} onChanged={setProduct} />}
      {product && <GalleryEditor product={product} onChanged={setProduct} />}
    </Stack>
  );
}
