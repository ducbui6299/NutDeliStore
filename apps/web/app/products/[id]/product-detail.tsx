"use client";
import { useCart } from "../../cart/cart-provider";
import { useState } from "react";
import { Carousel } from "@mantine/carousel";
import type { EmblaCarouselType } from "embla-carousel";
import {
  Alert,
  Button,
  Group,
  Image,
  NumberInput,
  Radio,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import type { PublicProduct } from "@nutdeli/contracts";
import classes from "./product-detail.module.css";
export function ProductDetail({ initial }: { initial: PublicProduct }) {
  const cart = useCart();
  const [quantity, setQuantity] = useState<number | string>(1);
  const [product, setProduct] = useState(initial);
  const [selected, setSelected] = useState("");
  const [imageIndex, setImageIndex] = useState(0);
  const [embla, setEmbla] = useState<EmblaCarouselType | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const variant = product.variants.find(
    (item) => item.id === selected && item.available,
  );
  const money = (price: number) =>
    new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(price);
  async function refresh() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/products/" + product.id, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error();
      const next: PublicProduct = await response.json();
      if (
        selected &&
        !next.variants.some((item) => item.id === selected && item.available)
      ) {
        setSelected("");
        setNotice(
          "Quy cách đã chọn không còn bán hoặc đã hết hàng. Vui lòng chọn lại.",
        );
      }
      setProduct(next);
    } catch {
      setSelected("");
      setError(
        "Chưa thể xác nhận sản phẩm. Vui lòng tải lại trang trước khi chọn.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <Stack mt="xl" gap="xl">
      <Title order={1}>{product.name}</Title>
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
        <Stack>
          <Carousel
            aria-label="Thư viện ảnh sản phẩm"
            onSlideChange={setImageIndex}
            getIndicatorProps={(index) => ({
              "aria-label": "Chọn ảnh " + (index + 1),
            })}
            getEmblaApi={setEmbla}
            withIndicators={product.gallery.length > 1}
            withControls={product.gallery.length > 1}
            slideGap="md"
            classNames={{ root: classes.gallery }}
            nextControlProps={{ "aria-label": "Ảnh tiếp theo" }}
            previousControlProps={{ "aria-label": "Ảnh trước" }}
          >
            {product.gallery.map((image, index) => (
              <Carousel.Slide key={image.id}>
                <Image
                  src={image.url}
                  alt={product.name + " — ảnh " + (index + 1)}
                  height={360}
                  fit="contain"
                />
              </Carousel.Slide>
            ))}
          </Carousel>
          <Group aria-label="Chọn ảnh sản phẩm">
            {product.gallery.map((image, index) => (
              <Button
                key={image.id}
                variant="light"
                size="compact-sm"
                aria-label={"Xem ảnh " + (index + 1)}
                aria-pressed={imageIndex === index}
                onClick={() => embla?.scrollTo(index, true)}
              >
                <Image
                  src={image.url}
                  alt=""
                  height={48}
                  w={64}
                  fit="contain"
                />
              </Button>
            ))}
          </Group>
        </Stack>
        <Stack>
          <Text size="xl" fw={700} c="green.8">
            Từ {money(product.priceFrom)}
          </Text>
          <Radio.Group
            label="Chọn quy cách"
            value={variant?.id ?? ""}
            onChange={(value) => {
              setSelected(value);
              setNotice("");
            }}
            description="Chọn đúng quy cách cửa hàng đang bán."
          >
            <Stack mt="sm">
              {product.variants.map((item) => (
                <Radio
                  key={item.id}
                  value={item.id}
                  disabled={!item.available || !!error}
                  label={item.label + " · " + money(item.price)}
                  description={
                    item.mode === "pre-order"
                      ? "Hàng đặt trước · Chuẩn bị dự kiến: " +
                        item.preparationEstimate
                      : item.available
                        ? "Hàng có sẵn"
                        : "Hết hàng"
                  }
                />
              ))}
            </Stack>
          </Radio.Group>
          {variant ? (
            <Text role="status">
              Đã chọn: {variant.label} · {money(variant.price)}
              {variant.mode === "pre-order"
                ? " · Chuẩn bị dự kiến: " + variant.preparationEstimate
                : " · Hàng có sẵn"}
            </Text>
          ) : (
            <Text>Vui lòng chọn một quy cách còn bán.</Text>
          )}
          {notice && (
            <Alert role="status" color="yellow">
              {notice}
            </Alert>
          )}
          {error && (
            <Alert role="alert" color="red">
              {error}
            </Alert>
          )}
          <NumberInput
            label="Số lượng"
            min={1}
            max={1000}
            allowDecimal={false}
            allowNegative={false}
            value={quantity}
            onChange={setQuantity}
            clampBehavior="strict"
          />
          <Button
            disabled={
              !cart.ready ||
              !variant ||
              !!error ||
              pending ||
              typeof quantity !== "number" ||
              !Number.isSafeInteger(quantity) ||
              quantity < 1 ||
              quantity > 1000
            }
            onClick={() => {
              if (
                variant &&
                typeof quantity === "number" &&
                cart.add(product, variant, quantity)
              )
                setNotice("Đã thêm vào giỏ hàng.");
            }}
          >
            Thêm vào giỏ
          </Button>
          {cart.notice && (
            <Alert color="yellow" role="status">
              {cart.notice}
            </Alert>
          )}
          <Button variant="light" loading={pending} onClick={refresh}>
            Cập nhật tình trạng
          </Button>
        </Stack>
      </SimpleGrid>
      <section>
        <Title order={2} size="h3">
          Thông tin sản phẩm
        </Title>
        <Text mt="md" className={classes.description}>
          {product.description}
        </Text>
      </section>
    </Stack>
  );
}
