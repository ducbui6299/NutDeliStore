import type { StoredImage } from "../media/storage.js";
import { ObjectId, type Db, type Sort } from "mongodb";
export interface CategoryDocument {
  _id: ObjectId;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}
export interface ListQuery {
  page: number;
  limit: number;
  skip: number;
  q: string;
}
export interface PublicProductListQuery extends ListQuery {
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: "newest" | "price-asc" | "price-desc";
}
export interface VariantDocument {
  id: string;
  label: string;
  price: number;
  active: boolean;
  mode: "in-stock" | "pre-order";
  inventoryBalance: number;
  preparationEstimate?: string;
}
export interface ProductDocument {
  gallery: StoredImage[];
  thumbnailId: string | null;
  _id: ObjectId;
  name: string;
  description: string;
  revision: number;
  variants: VariantDocument[];
  priceFrom: number | null;
  categoryId: string;
  status: "draft" | "hidden" | "published";
  createdAt: Date;
  updatedAt: Date;
}
export type PublicCategoryDocument = Pick<CategoryDocument, "_id" | "name">;
export type PublicProductDocument = Pick<
  ProductDocument,
  | "_id"
  | "name"
  | "description"
  | "categoryId"
  | "priceFrom"
  | "gallery"
  | "thumbnailId"
> & {
  variants: (Pick<
    VariantDocument,
    "id" | "label" | "price" | "mode" | "preparationEstimate"
  > & { available: boolean })[];
};
export interface ProductListQuery extends ListQuery {
  categoryId?: string;
  status?: "draft" | "hidden" | "published";
  sort: "newest" | "name-asc" | "name-desc";
}
export type ProductInput = Pick<
  ProductDocument,
  "name" | "description" | "categoryId"
>;
export type ProductPatch = Partial<
  ProductInput & Pick<ProductDocument, "status">
>;
function escapeLiteral(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
export function catalogRepository(database: Db) {
  const categories = database.collection<CategoryDocument>("categories");
  const products = database.collection<ProductDocument>("products");
  let indexes: Promise<unknown> | undefined;
  function ensureIndexes() {
    indexes ??= Promise.all([
      categories.createIndex({ name: 1, _id: 1 }),
      products.createIndex({ createdAt: -1, _id: -1 }),
      products.createIndex({ status: 1, createdAt: -1, _id: -1 }),
      products.createIndex({ name: 1, _id: 1 }),
      products.createIndex({ status: 1, priceFrom: 1, _id: 1 }),
      products.createIndex({ status: 1, categoryId: 1, priceFrom: 1, _id: 1 }),
      products.createIndex({
        status: 1,
        categoryId: 1,
        createdAt: -1,
        _id: -1,
      }),
    ]).catch((error) => {
      indexes = undefined;
      throw error;
    });
    return indexes;
  }

  return {
    async listPublicProducts(query: PublicProductListQuery) {
      await ensureIndexes();
      const filter = {
        status: "published" as const,
        ...(query.q
          ? { name: { $regex: escapeLiteral(query.q), $options: "i" } }
          : {}),
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.minPrice !== undefined || query.maxPrice !== undefined
          ? {
              priceFrom: {
                $gte: query.minPrice ?? 0,
                ...(query.maxPrice !== undefined
                  ? { $lte: query.maxPrice }
                  : {}),
              },
            }
          : {}),
      };
      const sort: Sort =
        query.sort === "price-asc"
          ? { priceFrom: 1, _id: 1 }
          : query.sort === "price-desc"
            ? { priceFrom: -1, _id: -1 }
            : { createdAt: -1, _id: -1 };
      const [items, total] = await Promise.all([
        products
          .find(filter, {
            projection: {
              _id: 1,
              name: 1,
              categoryId: 1,
              priceFrom: 1,
              gallery: {
                $filter: {
                  input: "$gallery",
                  as: "image",
                  cond: { $eq: ["$$image.id", "$thumbnailId"] },
                },
              },
              thumbnailId: 1,
            },
          })
          .sort(sort)
          .skip(query.skip)
          .limit(query.limit)
          .toArray(),
        products.countDocuments(filter),
      ]);
      return { items, total };
    },
    publish: (id: string, revision: number, priceFrom: number) =>
      products.findOneAndUpdate(
        {
          _id: new ObjectId(id),
          ...(revision === 0
            ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] }
            : { revision }),
        },
        {
          $set: { status: "published", priceFrom, updatedAt: new Date() },
          $inc: { revision: 1 },
        },
        { returnDocument: "after" },
      ),
    async listProducts(query: ProductListQuery) {
      await ensureIndexes();
      const filter = {
        ...(query.q
          ? { name: { $regex: escapeLiteral(query.q), $options: "i" } }
          : {}),
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.status ? { status: query.status } : {}),
      };
      const direction = query.sort === "name-desc" ? -1 : 1;
      const sort: Sort =
        query.sort === "newest"
          ? { createdAt: -1 as const, _id: -1 as const }
          : { name: direction as 1 | -1, _id: direction as 1 | -1 };
      const [items, total] = await Promise.all([
        products
          .find(filter, {
            projection: {
              _id: 1,
              name: 1,
              categoryId: 1,
              status: 1,
              createdAt: 1,
              updatedAt: 1,
            },
          })
          .sort(sort)
          .skip(query.skip)
          .limit(query.limit)
          .toArray(),
        products.countDocuments(filter),
      ]);
      return { items, total };
    },
    findPublicProduct: (id: string) =>
      products.findOne<PublicProductDocument>(
        { _id: new ObjectId(id), status: "published" },
        {
          projection: {
            _id: 1,
            name: 1,
            description: 1,
            categoryId: 1,
            priceFrom: 1,
            "gallery.id": 1,
            "gallery.width": 1,
            "gallery.height": 1,
            thumbnailId: 1,
            variants: {
              $map: {
                input: {
                  $filter: {
                    input: "$variants",
                    as: "variant",
                    cond: { $eq: ["$$variant.active", true] },
                  },
                },
                as: "variant",
                in: {
                  id: "$$variant.id",
                  label: "$$variant.label",
                  price: "$$variant.price",
                  mode: "$$variant.mode",
                  preparationEstimate: "$$variant.preparationEstimate",
                  available: {
                    $or: [
                      { $eq: ["$$variant.mode", "pre-order"] },
                      { $gt: ["$$variant.inventoryBalance", 0] },
                    ],
                  },
                },
              },
            },
          },
        },
      ),
    findProduct: (id: string) => products.findOne({ _id: new ObjectId(id) }),
    async createProduct(input: ProductInput) {
      const now = new Date();
      const item: ProductDocument = {
        _id: new ObjectId(),
        ...input,
        status: "draft",
        revision: 0,
        gallery: [],
        thumbnailId: null,
        variants: [],
        priceFrom: null,
        createdAt: now,
        updatedAt: now,
      };
      await products.insertOne(item);
      return item;
    },
    updateProduct: (id: string, patch: ProductPatch) =>
      products.findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { ...patch, updatedAt: new Date() }, $inc: { revision: 1 } },
        { returnDocument: "after" },
      ),
    updateGallery: (
      id: string,
      revision: number,
      gallery: StoredImage[],
      thumbnailId: string | null,
    ) =>
      products.findOneAndUpdate(
        {
          _id: new ObjectId(id),
          ...(revision === 0
            ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] }
            : { revision }),
        },
        {
          $set: { gallery, thumbnailId, updatedAt: new Date() },
          $inc: { revision: 1 },
        },
        { returnDocument: "after" },
      ),
    updateVariants: (
      id: string,
      revision: number,
      variants: VariantDocument[],
      priceFrom: number | null,
    ) =>
      products.findOneAndUpdate(
        {
          _id: new ObjectId(id),
          ...(revision === 0
            ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] }
            : { revision }),
        },
        {
          $set: { variants, priceFrom, updatedAt: new Date() },
          $inc: { revision: 1 },
        },
        { returnDocument: "after" },
      ),
    async listCategories(query: ListQuery, publicOnly = false) {
      await ensureIndexes();
      const filter = query.q
        ? { name: { $regex: escapeLiteral(query.q), $options: "i" } }
        : {};
      const [items, total] = await Promise.all([
        categories
          .find(filter, publicOnly ? { projection: { _id: 1, name: 1 } } : {})
          .sort({ name: 1, _id: 1 })
          .skip(query.skip)
          .limit(query.limit)
          .toArray(),
        categories.countDocuments(filter),
      ]);
      return { items, total };
    },
    findPublicCategory: (id: string) =>
      categories.findOne<PublicCategoryDocument>(
        { _id: new ObjectId(id) },
        { projection: { _id: 1, name: 1 } },
      ),
    findCategory: (id: string) => categories.findOne({ _id: new ObjectId(id) }),
    async createCategory(name: string) {
      const now = new Date();
      const item: CategoryDocument = {
        _id: new ObjectId(),
        name,
        createdAt: now,
        updatedAt: now,
      };
      await categories.insertOne(item);
      return item;
    },
    updateCategory: (id: string, name: string) =>
      categories.findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { name, updatedAt: new Date() } },
        { returnDocument: "after" },
      ),
  };
}
