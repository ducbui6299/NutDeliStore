import "@mantine/core/styles.css";
import "@mantine/carousel/styles.css";
import "./globals.css";
import { ColorSchemeScript, mantineHtmlProps } from "@mantine/core";
import { Providers } from "./providers";
export const metadata = {
  title: "Cửa hàng · Hạt lành mỗi ngày",
  description: "Các loại hạt và thực phẩm từ hạt cho bữa ăn lành.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" {...mantineHtmlProps}>
      <head>
        <ColorSchemeScript defaultColorScheme="light" />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
