import { Skeleton, Stack, Text } from "@mantine/core";
export default function Loading() {
  return (
    <main aria-busy="true" style={{ padding: "3rem 6vw" }}>
      <Stack maw={760}>
        <Text role="status">Đang tải cửa hàng…</Text>
        <Skeleton height={30} width="30%" />
        <Skeleton height={100} />
        <Skeleton height={65} />
        <Skeleton height={170} />
      </Stack>
    </main>
  );
}
