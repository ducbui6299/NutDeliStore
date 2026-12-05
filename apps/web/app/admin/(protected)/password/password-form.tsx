"use client";
import { useState } from "react";
import {
  Alert,
  Button,
  Paper,
  PasswordInput,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useAdminSession } from "../../admin-frame";

export function PasswordForm() {
  const session = useAdminSession();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const form = useForm({
    initialValues: { currentPassword: "", newPassword: "", confirmation: "" },
    validate: {
      newPassword: (value) =>
        value.length >= 12 && value.length <= 128
          ? null
          : "Mật khẩu mới phải có từ 12 đến 128 ký tự.",
      confirmation: (value, values) =>
        value === values.newPassword ? null : "Mật khẩu nhập lại không khớp.",
    },
  });
  async function submit(values: typeof form.values) {
    if (pending) return;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/password", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": session.csrfToken,
        },
        body: JSON.stringify({
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        }),
      });
      if (response.ok || response.status === 401) {
        window.location.replace(
          response.ok
            ? "/admin/login?passwordChanged=1"
            : "/admin/login?expired=1",
        );
        return;
      }
      const result = await response.json();
      setMessage(
        response.status === 400
          ? result.error.message
          : "Chưa thể đổi mật khẩu. Vui lòng tải lại trang và thử lại.",
      );
    } catch {
      setMessage("Không thể kết nối. Vui lòng thử lại.");
    }
    form.reset();
    setPending(false);
  }
  return (
    <Paper withBorder radius="md" p="lg" maw={520}>
      <Stack>
        <Title order={1}>Đổi mật khẩu</Title>
        <Text c="dimmed">
          Sau khi đổi mật khẩu, mọi phiên làm việc sẽ kết thúc. Bạn cần đăng
          nhập lại.
        </Text>
        <form onSubmit={form.onSubmit(submit)}>
          <Stack>
            {message && (
              <Alert role="alert" color="red">
                {message}
              </Alert>
            )}
            <PasswordInput
              label="Mật khẩu hiện tại"
              autoComplete="current-password"
              required
              maxLength={128}
              disabled={pending}
              {...form.getInputProps("currentPassword")}
            />
            <PasswordInput
              label="Mật khẩu mới"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              disabled={pending}
              {...form.getInputProps("newPassword")}
            />
            <PasswordInput
              label="Nhập lại mật khẩu mới"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              disabled={pending}
              {...form.getInputProps("confirmation")}
            />
            <Button type="submit" loading={pending}>
              Đổi mật khẩu
            </Button>
          </Stack>
        </form>
      </Stack>
    </Paper>
  );
}
