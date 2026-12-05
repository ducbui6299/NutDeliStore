import { ObjectId } from "mongodb";
import type {
  Category,
  Page,
  AdminProduct,
  AdminProductSummary,
} from "@nutdeli/contracts";
import type {
  catalogRepository,
  CategoryDocument,
  ListQuery,
  ProductDocument,
  ProductListQuery,
  ProductInput,
  ProductPatch,
  VariantDocument,
} from "./repository.js";
export class CatalogError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function categoryDto(item: CategoryDocument): Category {
  return {
    id: item._id.toHexString(),
    name: item.name,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}
function productSummary(item: ProductDocument): AdminProductSummary {
  return {
    id: item._id.toHexString(),
    name: item.name,
    categoryId: item.categoryId,
    status: item.status,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}
export function productDto(item: ProductDocument): AdminProduct {
  const id = item._id.toHexString();
  return {
    ...productSummary(item),
    description: item.description,
    revision: item.revision ?? 0,
    gallery: (item.gallery ?? []).map((image) => ({
      id: image.id,
      width: image.width,
      height: image.height,
      url: "/api/admin/products/" + id + "/gallery/" + image.id,
    })),
    thumbnailId: item.thumbnailId ?? null,
    priceFrom: item.priceFrom ?? null,
    variants: (item.variants ?? []).map((variant) => ({
      id: variant.id,
      label: variant.label,
      price: variant.price,
      active: variant.active,
      ...(variant.mode === "in-stock"
        ? {
            mode: "in-stock" as const,
            stock: variant.inventoryBalance,
            available: variant.active && variant.inventoryBalance > 0,
          }
        : {
            mode: "pre-order" as const,
            preparationEstimate: variant.preparationEstimate!,
            available: variant.active,
          }),
    })),
  };
}
function missing(): never {
  throw new CatalogError(
    404,
    "CATALOG_NOT_FOUND",
    "Không tìm thấy danh mục hoặc sản phẩm.",
  );
}
export function catalogService(
  repository: ReturnType<typeof catalogRepository>,
) {
  return {
    async listProducts(
      query: ProductListQuery,
    ): Promise<Page<AdminProductSummary>> {
      const { items, total } = await repository.listProducts(query);
      return {
        items: items.map(productSummary),
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      };
    },
    async getProduct(id: string) {
      const item = await repository.findProduct(id);
      return item ? productDto(item) : missing();
    },
    async createProduct(input: ProductInput) {
      if (!(await repository.findCategory(input.categoryId)))
        throw new CatalogError(
          400,
          "INVALID_CATEGORY",
          "Vui lòng chọn danh mục hợp lệ.",
        );
      return productDto(await repository.createProduct(input));
    },
    async updateProduct(id: string, patch: ProductPatch) {
      if (
        patch.categoryId &&
        !(await repository.findCategory(patch.categoryId))
      )
        throw new CatalogError(
          400,
          "INVALID_CATEGORY",
          "Vui lòng chọn danh mục hợp lệ.",
        );
      const item = await repository.updateProduct(id, patch);
      return item ? productDto(item) : missing();
    },
    async saveVariant(
      id: string,
      revision: number,
      input: VariantInput,
      variantId?: string,
    ) {
      const product = await repository.findProduct(id);
      if (!product) return missing();
      if ((product.revision ?? 0) !== revision) conflict();
      const variants = product.variants ?? [];
      const current = variantId
        ? variants.find((variant) => variant.id === variantId)
        : undefined;
      if (variantId && !current) return missing();
      if (!current && variants.length >= 100)
        throw new CatalogError(
          400,
          "VARIANT_LIMIT",
          "Mỗi sản phẩm có tối đa 100 quy cách.",
        );
      const variant: VariantDocument = {
        id: current?.id ?? new ObjectId().toHexString(),
        label: input.label,
        price: input.price,
        active: input.active,
        mode: input.mode,
        inventoryBalance:
          input.mode === "in-stock"
            ? (input.stock ?? current?.inventoryBalance ?? 0)
            : (current?.inventoryBalance ?? 0),
        ...(input.mode === "pre-order"
          ? { preparationEstimate: input.preparationEstimate }
          : {}),
      };
      const updated = current
        ? variants.map((value) => (value.id === current.id ? variant : value))
        : [...variants, variant];
      const activePrices = updated
        .filter((value) => value.active)
        .map((value) => value.price);
      const result = await repository.updateVariants(
        id,
        revision,
        updated,
        activePrices.length ? Math.min(...activePrices) : null,
      );
      if (!result) conflict();
      return productDto(result);
    },
    async listCategories(query: ListQuery): Promise<Page<Category>> {
      const { items, total } = await repository.listCategories(query);
      return {
        items: items.map(categoryDto),
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      };
    },
    async getCategory(id: string) {
      const item = await repository.findCategory(id);
      return item ? categoryDto(item) : missing();
    },
    async createCategory(name: string) {
      return categoryDto(await repository.createCategory(name));
    },
    async updateCategory(id: string, name: string) {
      const item = await repository.updateCategory(id, name);
      return item ? categoryDto(item) : missing();
    },
  };
}

export type VariantInput = { label: string; price: number; active: boolean } & (
  | { mode: "in-stock"; stock?: number }
  | { mode: "pre-order"; preparationEstimate: string }
);
function conflict(): never {
  throw new CatalogError(
    409,
    "PRODUCT_CONFLICT",
    "Sản phẩm đã thay đổi. Tải lại trước khi lưu để giữ dữ liệu mới nhất.",
  );
}
