import { Container, Skeleton, Stack } from "@mantine/core";
export default function AdminLoading() {
  return (
    <Container size="lg" py="xl" role="status" aria-label="Đang tải quản trị">
      <Stack>
        <Skeleton height={64} />
        <Skeleton height={160} />
      </Stack>
    </Container>
  );
}
