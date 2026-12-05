import { Paper, Stack, Text, Title } from "@mantine/core";
export default function AdminPage() {
  return (
    <Paper withBorder radius="md" p="xl">
      <Stack>
        <Title order={1}>Khu vực quản trị</Title>
        <Text>
          Chào mừng bạn trở lại. Bạn đã đăng nhập vào khu vực quản trị cửa hàng.
        </Text>
      </Stack>
    </Paper>
  );
}
