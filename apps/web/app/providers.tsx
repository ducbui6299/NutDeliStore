"use client";
import { MantineProvider } from "@mantine/core";
import { CartProvider, CartNavigation } from "./cart/cart-provider";
import { theme } from "./theme";
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MantineProvider theme={theme} defaultColorScheme="light">
      <CartProvider>
        <CartNavigation />
        {children}
      </CartProvider>
    </MantineProvider>
  );
}
