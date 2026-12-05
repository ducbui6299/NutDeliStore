"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import type { AdminSession } from "@nutdeli/contracts";
import {
  Alert,
  Anchor,
  Button,
  Container,
  Group,
  Paper,
  Stack,
  Text,
} from "@mantine/core";
import Link from "next/link";
import styles from "./admin-frame.module.css";
const AdminContext = createContext<AdminSession | null>(null);
export function useAdminSession() {
  const session = useContext(AdminContext);
  if (!session) throw new Error("Admin session provider required");
  return session;
}
export function AdminFrame({
  session,
  children,
}: {
  session: AdminSession;
  children: ReactNode;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function logout() {
    if (pending) return;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/logout", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "X-CSRF-Token": session.csrfToken },
      });
      if (response.ok || response.status === 401) {
        window.location.replace(
          response.status === 401 ? "/admin/login?expired=1" : "/admin/login",
        );
        return;
      }
      setMessage("Chưa thể đăng xuất. Vui lòng tải lại trang và thử lại.");
    } catch {
      setMessage("Không thể kết nối. Vui lòng thử lại.");
    }
    setPending(false);
  }
  return (
    <AdminContext.Provider value={session}>
      <Container size="lg" py="xl" component="main">
        <Stack gap="lg">
          <Paper withBorder p="md" radius="md">
            <Group justify="space-between" wrap="wrap">
              <Anchor component={Link} href="/">
                ← Về cửa hàng
              </Anchor>
              <Group>
                <Text>{session.admin.username}</Text>
                <Anchor component={Link} href="/admin/password">
                  Đổi mật khẩu
                </Anchor>
                <Button variant="light" onClick={logout} loading={pending}>
                  Đăng xuất
                </Button>
              </Group>
            </Group>
          </Paper>
          {message && (
            <Alert role="alert" color="red">
              {message}
            </Alert>
          )}
          <div className={styles.layout}>
            <Paper
              component="nav"
              aria-label="Quản trị"
              withBorder
              p="md"
              radius="md"
            >
              <Stack gap="sm">
                <Anchor component={Link} href="/admin">
                  Tổng quan
                </Anchor>
                <Anchor component={Link} href="/admin/categories">
                  Danh mục
                </Anchor>
                <Anchor component={Link} href="/admin/orders">
                  Đơn hàng
                </Anchor>
                <Anchor component={Link} href="/admin/settings">
                  Cấu hình cửa hàng
                </Anchor>
                <Anchor component={Link} href="/admin/products">
                  Sản phẩm
                </Anchor>
              </Stack>
            </Paper>
            <div className={styles.content}>{children}</div>
          </div>
        </Stack>
      </Container>
    </AdminContext.Provider>
  );
}
