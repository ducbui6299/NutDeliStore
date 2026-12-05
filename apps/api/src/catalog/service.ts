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
      ...image,
      url: "/api/admin/products/" + id + "/gallery/" + image.id,
    })),
    thumbnailId: item.thumbnailId ?? null,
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
