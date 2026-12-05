"use client";
import { Alert, Button, Container, Stack } from "@mantine/core";
export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <Container size="sm" py="xl" component="main">
      <Stack>
        <Alert color="red" role="alert">
          Chưa thể tải khu vực quản trị. Vui lòng thử lại.
        </Alert>
        <Button onClick={reset}>Thử lại</Button>
      </Stack>
    </Container>
  );
}
