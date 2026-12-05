import { Container, Skeleton, Stack } from "@mantine/core";
export default function Loading() {
  return (
    <Container py="xl">
      <Stack aria-label="Đang tải sản phẩm">
        <Skeleton height={40} />
        <Skeleton height={360} />
      </Stack>
    </Container>
  );
}
