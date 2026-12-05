"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  FileInput,
  Group,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import type { PublicSettings } from "@nutdeli/contracts";
import { useAdminSession } from "../../admin-frame";
import { ShopBrand } from "../../../../components/shop-brand";

function validFee(value: string) {
  return /^(0|[1-9][0-9]*)$/.test(value) && Number(value) <= 1_000_000_000;
}
export function SettingsForm() {
  const session = useAdminSession();
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<"settings" | "logo" | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const input = useRef<HTMLButtonElement>(null);
  const form = useForm({
    initialValues: { shopName: "", shippingFee: "" },
    validate: {
      shopName: (value) =>
        value.trim().length >= 1 && value.trim().length <= 100
          ? null
          : "Nhập tên cửa hàng từ 1 đến 100 ký tự.",
      shippingFee: (value) =>
        validFee(value) ? null : "Nhập số nguyên VND từ 0 đến 1.000.000.000.",
    },
  });
  const setValues = form.setValues;
  const resetDirty = form.resetDirty;
  const hydrateForm = useCallback(
    (result: PublicSettings) => {
      const values = {
        shopName: result.shopName,
        shippingFee: String(result.shippingFee),
      };
      setValues(values);
      resetDirty(values);
    },
    [setValues, resetDirty],
  );

  const load = useCallback(
    (signal?: AbortSignal) =>
      fetch("/api/admin/settings", {
        cache: "no-store",
        credentials: "same-origin",
        signal,
      })
        .then(async (response) => {
          if (response.status === 401) {
            window.location.replace("/admin/login?expired=1");
            return;
          }
          if (!response.ok) throw new Error("load");
          const result: PublicSettings = await response.json();
          if (signal?.aborted) return;
          setSettings(result);
          hydrateForm(result);
        })
        .catch(() => {
          if (!signal?.aborted)
            setError("Không thể tải cấu hình. Vui lòng thử lại.");
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        }),
    [hydrateForm],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  async function mutate(kind: "settings" | "logo", body: string | FormData) {
    if (pending) return;
    setPending(kind);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(
        kind === "logo" ? "/api/admin/settings/logo" : "/api/admin/settings",
        {
          method: kind === "logo" ? "POST" : "PATCH",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "X-CSRF-Token": session.csrfToken,
            ...(kind === "settings"
              ? { "Content-Type": "application/json" }
              : {}),
          },
          body,
        },
      );
      if (response.status === 401) {
        window.location.replace("/admin/login?expired=1");
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        setError(
          response.status === 403
            ? "Phiên bảo mật không hợp lệ. Vui lòng tải lại trang."
            : (result.error?.message ?? "Chưa thể lưu. Vui lòng thử lại."),
        );
        return;
      }
      setSettings(result);
      if (kind === "settings") {
        hydrateForm(result);
        setSuccess("Đã lưu cấu hình cửa hàng.");
      } else {
        setFile(null);
        setSuccess("Đã lưu logo cửa hàng.");
      }
    } catch {
      setError("Không thể kết nối. Vui lòng thử lại.");
    } finally {
      setPending(null);
    }
  }
  function save(values: typeof form.values) {
    const changes: { shopName?: string; shippingFee?: number } = {};
    if (form.isDirty("shopName")) changes.shopName = values.shopName;
    if (form.isDirty("shippingFee"))
      changes.shippingFee = Number(values.shippingFee);
    if (!Object.keys(changes).length) {
      setError("");
      setSuccess("Cấu hình đã được lưu.");
      return;
    }
    void mutate("settings", JSON.stringify(changes));
  }

  function upload() {
    if (!file) {
      setError("Chọn một ảnh logo trước khi tải lên.");
      input.current?.focus();
      return;
    }
    const body = new FormData();
    body.append("logo", file);
    void mutate("logo", body);
  }
  return (
    <Paper withBorder p="lg" radius="md" maw={640}>
      <Stack>
        <Title order={1}>Cấu hình cửa hàng</Title>
        <Text c="dimmed">
          Tên và logo xuất hiện ở cửa hàng. Phí giao hàng cố định áp dụng một
          lần cho đơn hàng mới.
        </Text>
        {error && (
          <Alert color="red" role="alert">
            {error}
          </Alert>
        )}
        {loading ? (
          <Text role="status">Đang tải cấu hình…</Text>
        ) : !settings ? (
          <Button
            onClick={() => {
              setLoading(true);
              setError("");
              void load();
            }}
          >
            Tải lại cấu hình
          </Button>
        ) : (
          <>
            <form onSubmit={form.onSubmit(save)}>
              <Stack>
                <TextInput
                  label="Tên cửa hàng"
                  required
                  maxLength={100}
                  disabled={!!pending}
                  {...form.getInputProps("shopName")}
                />
                <TextInput
                  label="Phí giao hàng (VND)"
                  description="Số nguyên từ 0 đến 1.000.000.000; nhập 0 để miễn phí giao hàng."
                  inputMode="numeric"
                  required
                  disabled={!!pending}
                  {...form.getInputProps("shippingFee")}
                />
                <Group>
                  <Button
                    type="submit"
                    loading={pending === "settings"}
                    disabled={!!pending}
                  >
                    Lưu cấu hình
                  </Button>
                </Group>
              </Stack>
            </form>
            <Title order={2} size="h3" mt="md">
              Logo cửa hàng
            </Title>
            <ShopBrand settings={settings} />
            {!settings.logoUrl && (
              <Text c="dimmed">
                Chưa có logo. Cửa hàng hiển thị tên đã cấu hình.
              </Text>
            )}
            <FileInput
              ref={input}
              label="Chọn logo mới"
              description="Một ảnh JPEG, PNG hoặc WebP, tối đa 5 MB."
              accept="image/jpeg,image/png,image/webp"
              value={file}
              onChange={setFile}
              disabled={!!pending}
              clearable
            />
            <Group>
              <Button
                onClick={upload}
                loading={pending === "logo"}
                disabled={!!pending}
              >
                Tải logo lên
              </Button>
            </Group>
          </>
        )}
        {pending && (
          <Text role="status">
            {pending === "logo" ? "Đang xử lý logo…" : "Đang lưu cấu hình…"}
          </Text>
        )}
        {success && (
          <Alert color="green" role="status">
            {success}
          </Alert>
        )}
      </Stack>
    </Paper>
  );
}
