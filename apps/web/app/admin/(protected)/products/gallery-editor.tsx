"use client";
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  FileInput,
  Group,
  Paper,
  Radio,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import type { AdminProduct } from "@nutdeli/contracts";
import { useAdminSession } from "../../admin-frame";
import { catalogRequest, mutationHeaders } from "../../catalog/client";
import styles from "./gallery-editor.module.css";

export function GalleryEditor({
  product,
  onChanged,
}: {
  product: AdminProduct;
  onChanged: (product: AdminProduct) => void;
}) {
  const session = useAdminSession();
  const [selection, setSelection] = useState<{ file: File; url: string }[]>([]);
  const files = selection.map((item) => item.file);
  const previews = selection.map((item) => ({
    url: item.url,
    name: item.file.name,
  }));
  function setFiles(files: File[]) {
    setSelection(
      files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    );
  }
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(
    () => () => selection.forEach((item) => URL.revokeObjectURL(item.url)),
    [selection],
  );
  async function perform(
    action: () => Promise<AdminProduct>,
    uploaded = false,
    successText = "Đã lưu thư viện ảnh.",
  ) {
    if (pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      onChanged(await action());
      if (uploaded) setFiles([]);
      setNotice(successText);
    } catch (error) {
      setError(
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : "Chưa thể lưu thư viện ảnh. Vui lòng thử lại.",
      );
    } finally {
      setPending(false);
    }
  }
  function update(ids: string[], thumbnailId?: string) {
    void perform(() =>
      catalogRequest<AdminProduct>("/products/" + product.id + "/gallery", {
        method: "PATCH",
        headers: mutationHeaders(session.csrfToken),
        body: JSON.stringify({
          revision: product.revision,
          imageIds: ids,
          ...(thumbnailId ? { thumbnailId } : {}),
        }),
      }),
    );
  }
  function move(index: number, offset: number) {
    const ids = product.gallery.map((image) => image.id);
    [ids[index], ids[index + offset]] = [ids[index + offset]!, ids[index]!];
    update(ids);
  }
  return (
    <Paper
      component="section"
      withBorder
      p="md"
      mt="lg"
      aria-labelledby="gallery-heading"
      aria-busy={pending}
    >
      <Stack>
        <Title order={3} id="gallery-heading">
          Thư viện ảnh
        </Title>
        <Text size="sm" c="dimmed">
          Tối đa năm ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB. Mỗi chiều tối
          đa 8192 pixel, tổng tối đa 25 triệu pixel.
        </Text>
        {!product.gallery.length && (
          <Text>Chưa có ảnh. Sản phẩm nháp có thể để trống thư viện.</Text>
        )}
        <fieldset className={styles.fieldset} disabled={pending}>
          <Radio.Group
            label="Chọn ảnh đại diện"
            value={product.thumbnailId ?? ""}
            onChange={(id) =>
              update(
                product.gallery.map((image) => image.id),
                id,
              )
            }
          >
            <div className={styles.grid}>
              {product.gallery.map((image, index) => (
                <Paper key={image.id} withBorder p="sm" className={styles.card}>
                  {/* Uploaded images come only from our controlled authenticated media endpoint. */}
                  <img
                    src={image.url}
                    alt={"Ảnh sản phẩm " + (index + 1)}
                    className={styles.image}
                  />
                  <Radio
                    value={image.id}
                    label={"Ảnh đại diện " + (index + 1)}
                    mt="xs"
                    disabled={pending}
                  />
                  <Group gap="xs" mt="xs">
                    <Button
                      size="compact-xs"
                      variant="light"
                      disabled={pending || index === 0}
                      aria-label={"Chuyển ảnh " + (index + 1) + " lên"}
                      onClick={() => move(index, -1)}
                    >
                      Lên
                    </Button>
                    <Button
                      size="compact-xs"
                      variant="light"
                      disabled={pending || index === product.gallery.length - 1}
                      aria-label={"Chuyển ảnh " + (index + 1) + " xuống"}
                      onClick={() => move(index, 1)}
                    >
                      Xuống
                    </Button>
                    <Button
                      size="compact-xs"
                      variant="subtle"
                      color="red"
                      disabled={pending}
                      aria-label={"Xóa ảnh " + (index + 1)}
                      onClick={() =>
                        update(
                          product.gallery
                            .filter((other) => other.id !== image.id)
                            .map((other) => other.id),
                        )
                      }
                    >
                      Xóa
                    </Button>
                  </Group>
                </Paper>
              ))}
            </div>
          </Radio.Group>
          <FileInput
            label="Thêm ảnh JPEG, PNG hoặc WebP"
            placeholder="Chọn ảnh"
            accept="image/jpeg,image/png,image/webp"
            multiple
            value={files}
            onChange={(selected) => {
              setFiles(selected);
              setError("");
              setNotice("");
            }}
            disabled={pending || product.gallery.length === 5}
            clearable
            mt="md"
          />
          {previews.length > 0 && (
            <div className={styles.grid}>
              {previews.map((preview, index) => (
                <div key={preview.url}>
                  <img
                    src={preview.url}
                    alt={"Xem trước " + (index + 1) + ": " + preview.name}
                    className={styles.image}
                  />
                </div>
              ))}
            </div>
          )}
          <Button
            mt="sm"
            loading={pending}
            disabled={!files.length || pending}
            onClick={() => {
              if (files.length + product.gallery.length > 5) {
                setError("Mỗi sản phẩm có tối đa năm ảnh.");
                return;
              }
              if (
                files.some(
                  (file) =>
                    file.size > 5 * 1024 * 1024 ||
                    !["image/jpeg", "image/png", "image/webp"].includes(
                      file.type,
                    ),
                )
              ) {
                setError(
                  "Chỉ nhận ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB.",
                );
                return;
              }
              const form = new FormData();
              form.append("revision", String(product.revision));
              files.forEach((file) => form.append("images", file));
              void perform(
                () =>
                  catalogRequest<AdminProduct>(
                    "/products/" + product.id + "/gallery",
                    {
                      method: "POST",
                      headers: { "X-CSRF-Token": session.csrfToken },
                      body: form,
                    },
                  ),
                true,
              );
            }}
          >
            Tải ảnh lên
          </Button>
        </fieldset>
        {pending && <Text role="status">Đang xử lý thư viện ảnh…</Text>}
        {notice && (
          <Text role="status" c="green">
            {notice}
          </Text>
        )}
        {error && (
          <Alert color="red" role="alert">
            {error}
            <Button
              mt="xs"
              variant="light"
              disabled={pending}
              onClick={() =>
                void perform(
                  () => catalogRequest<AdminProduct>("/products/" + product.id),
                  false,
                  "Đã tải lại sản phẩm.",
                )
              }
            >
              Tải lại sản phẩm
            </Button>
          </Alert>
        )}
      </Stack>
    </Paper>
  );
}
