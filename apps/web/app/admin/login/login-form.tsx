"use client";
import { useState, type FormEvent } from "react";
import {
  Alert,
  Anchor,
  Button,
  Container,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import Link from "next/link";

export function LoginForm({
  expired,
  passwordChanged,
}: {
  expired: boolean;
  passwordChanged: boolean;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(
    passwordChanged
      ? "Đã đổi mật khẩu. Mọi phiên cũ đã kết thúc. Vui lòng đăng nhập lại."
      : expired
        ? "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
        : "",
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": "login",
        },
        body: JSON.stringify({ username, password }),
      });
      if (response.ok) {
        // A full navigation clears cached protected layouts after cookie changes.
        window.location.replace("/admin");
        return;
      }
      setMessage(
        response.status === 429
          ? "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút."
          : response.status === 401
            ? "Thông tin đăng nhập không đúng."
            : "Chưa thể đăng nhập. Vui lòng thử lại.",
      );
    } catch {
      setMessage("Không thể kết nối. Vui lòng thử lại.");
    }
    setPassword("");
    setPending(false);
  }
  return (
    <Container size={440} py="xl" component="main">
      <Stack gap="lg">
        <Anchor component={Link} href="/">
          ← Về cửa hàng
        </Anchor>
        <div>
          <Title order={1}>Đăng nhập quản trị</Title>
          <Text c="dimmed" mt="xs">
            Dùng tài khoản được cấp riêng để quản lý cửa hàng.
          </Text>
        </div>
        <Paper withBorder radius="md" p="lg">
          <form onSubmit={submit}>
            <Stack>
              {message && (
                <Alert
                  color={
                    passwordChanged && message.startsWith("Đã đổi mật khẩu.")
                      ? "green"
                      : "red"
                  }
                  role="alert"
                >
                  {message}
                </Alert>
              )}
              <TextInput
                label="Tên đăng nhập"
                name="username"
                autoComplete="username"
                required
                maxLength={80}
                value={username}
                onChange={(event) => setUsername(event.currentTarget.value)}
                disabled={pending}
              />
              <PasswordInput
                label="Mật khẩu"
                name="password"
                autoComplete="current-password"
                required
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
                disabled={pending}
              />
              <Button type="submit" fullWidth loading={pending}>
                Đăng nhập
              </Button>
            </Stack>
          </form>
        </Paper>
      </Stack>
    </Container>
  );
}
