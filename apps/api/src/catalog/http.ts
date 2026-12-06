import { VARIANT_LIMITS } from "@nutdeli/contracts";
import { Router, type RequestHandler, type ErrorRequestHandler } from "express";
import type { VariantInput, catalogService } from "./service.js";
import { CatalogError } from "./service.js";
import type {
  ListQuery,
  ProductListQuery,
  ProductPatch,
} from "./repository.js";
function invalid(): never {
  throw new CatalogError(
    400,
    "INVALID_CATALOG_INPUT",
    "Dữ liệu danh mục hoặc sản phẩm không hợp lệ.",
  );
}
function identifier(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/.test(value)) invalid();
  return value;
}
function variantIdentifier(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^(?:[a-f0-9]{24}|[a-f0-9]{32})$/.test(value)
  )
    invalid();
  return value;
}
function keys(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  const object = value as Record<string, unknown>;
  if (Object.keys(object).some((key) => !allowed.includes(key))) invalid();
  return object;
}
function text(value: unknown, max: number, empty = false) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    (!empty && !value.trim())
  )
    invalid();
  return empty ? value : value.trim();
}
function integer(value: unknown, fallback: number, maximum: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) invalid();
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum)
    invalid();
  return parsed;
}
export function listQuery(
  value: unknown,
  allowed: string[] = [],
  defaultLimit = 50,
): ListQuery {
  const query = keys(value, ["page", "limit", "q", ...allowed]);
  const page = integer(query.page, 1, Number.MAX_SAFE_INTEGER);
  const limit = integer(query.limit, defaultLimit, 100);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip) || skip > 1_000_000) invalid();
  return {
    page,
    limit,
    skip,
    q: query.q === undefined ? "" : text(query.q, 160, true).trim(),
  };
}
function productQuery(value: unknown): ProductListQuery {
  const query = keys(value, [
    "page",
    "limit",
    "q",
    "categoryId",
    "status",
    "sort",
  ]);
  const base = listQuery(query, ["categoryId", "status", "sort"]);
  const sort = query.sort === undefined ? "newest" : query.sort;
  if (sort !== "newest" && sort !== "name-asc" && sort !== "name-desc")
    invalid();
  if (
    query.status !== undefined &&
    query.status !== "draft" &&
    query.status !== "hidden" &&
    query.status !== "published"
  )
    invalid();
  return {
    ...base,
    sort,
    ...(query.categoryId === undefined
      ? {}
      : { categoryId: identifier(query.categoryId) }),
    ...(query.status === undefined
      ? {}
      : { status: query.status as "draft" | "hidden" | "published" }),
  };
}
function productPatch(value: unknown): ProductPatch {
  const body = keys(value, ["name", "description", "categoryId", "status"]);
  if (!Object.keys(body).length) invalid();
  const patch: ProductPatch = {};
  if ("name" in body) patch.name = text(body.name, 160);
  if ("description" in body)
    patch.description = text(body.description, 10000, true);
  if ("categoryId" in body) patch.categoryId = identifier(body.categoryId);
  if ("status" in body) {
    if (body.status !== "draft" && body.status !== "hidden") invalid();
    patch.status = body.status;
  }
  return patch;
}
function boundedNumber(value: unknown, max: number): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > max
  )
    invalid();
  return value;
}
function variantInput(
  value: unknown,
  creating: boolean,
): { revision: number; input: VariantInput } {
  const body = keys(value, [
    "revision",
    "label",
    "price",
    "active",
    "mode",
    "stock",
    "preparationEstimate",
  ]);
  const revision = boundedNumber(body.revision, Number.MAX_SAFE_INTEGER - 1);
  const base = {
    label: text(body.label, 160),
    price: boundedNumber(body.price, VARIANT_LIMITS.price),
    active: body.active,
  };
  if (typeof base.active !== "boolean") invalid();
  if (body.mode === "in-stock") {
    if ("preparationEstimate" in body || (creating && !("stock" in body)))
      invalid();
    return {
      revision,
      input: {
        ...base,
        active: base.active,
        mode: "in-stock",
        ...("stock" in body
          ? { stock: boundedNumber(body.stock, VARIANT_LIMITS.stock) }
          : {}),
      },
    };
  }
  if (body.mode === "pre-order") {
    if ("stock" in body) invalid();
    return {
      revision,
      input: {
        ...base,
        active: base.active,
        mode: "pre-order",
        preparationEstimate: text(body.preparationEstimate, 240),
      },
    };
  }
  return invalid();
}
const handle =
  (action: RequestHandler): RequestHandler =>
  async (request, response, next) => {
    try {
      await action(request, response, next);
    } catch (error) {
      if (error instanceof CatalogError) {
        response
          .status(error.status)
          .json({ error: { code: error.code, message: error.message } });
      } else next(error);
    }
  };
export function catalogRouter(service: ReturnType<typeof catalogService>) {
  const router = Router();
  router.post(
    "/products/:id/publish",
    handle(async (request, response) => {
      const body = keys(request.body, ["revision"]);
      const product = await service.publish(
        identifier(request.params.id),
        boundedNumber(body.revision, Number.MAX_SAFE_INTEGER - 1),
      );
      console.info(
        JSON.stringify({ event: "product_published", productId: product.id }),
      );
      response.json(product);
    }),
  );
  router.post(
    "/products/:id/variants",
    handle(async (request, response) => {
      const { revision, input } = variantInput(request.body, true);
      const product = await service.saveVariant(
        identifier(request.params.id),
        revision,
        input,
      );
      console.info(
        JSON.stringify({
          event: "variant_created",
          productId: product.id,
          variantId: product.variants.at(-1)!.id,
        }),
      );
      response.status(201).json(product);
    }),
  );
  router.patch(
    "/products/:id/variants/:variantId",
    handle(async (request, response) => {
      const { revision, input } = variantInput(request.body, false);
      const variantId = variantIdentifier(request.params.variantId);
      const product = await service.saveVariant(
        identifier(request.params.id),
        revision,
        input,
        variantId,
      );
      console.info(
        JSON.stringify({
          event: "variant_updated",
          productId: product.id,
          variantId,
        }),
      );
      response.json(product);
    }),
  );
  router.get(
    "/products",
    handle(async (request, response) => {
      response.json(await service.listProducts(productQuery(request.query)));
    }),
  );
  router.get(
    "/products/:id",
    handle(async (request, response) => {
      response.json(await service.getProduct(identifier(request.params.id)));
    }),
  );
  router.post(
    "/products",
    handle(async (request, response) => {
      const body = keys(request.body, ["name", "description", "categoryId"]);
      response.status(201).json(
        await service.createProduct({
          name: text(body.name, 160),
          description: text(body.description, 10000, true),
          categoryId: identifier(body.categoryId),
        }),
      );
      console.info(JSON.stringify({ event: "product_created" }));
    }),
  );
  router.patch(
    "/products/:id",
    handle(async (request, response) => {
      response.json(
        await service.updateProduct(
          identifier(request.params.id),
          productPatch(request.body),
        ),
      );
      console.info(JSON.stringify({ event: "product_updated" }));
    }),
  );
  router.get(
    "/categories",
    handle(async (request, response) => {
      response.json(await service.listCategories(listQuery(request.query)));
    }),
  );
  router.get(
    "/categories/:id",
    handle(async (request, response) => {
      response.json(await service.getCategory(identifier(request.params.id)));
    }),
  );
  router.post(
    "/categories",
    handle(async (request, response) => {
      const body = keys(request.body, ["name"]);
      response
        .status(201)
        .json(await service.createCategory(text(body.name, 100)));
      console.info(JSON.stringify({ event: "category_created" }));
    }),
  );
  router.patch(
    "/categories/:id",
    handle(async (request, response) => {
      const body = keys(request.body, ["name"]);
      response.json(
        await service.updateCategory(
          identifier(request.params.id),
          text(body.name, 100),
        ),
      );
      console.info(JSON.stringify({ event: "category_updated" }));
    }),
  );
  const malformedId: ErrorRequestHandler = (
    error,
    _request,
    response,
    next,
  ) => {
    if (error instanceof URIError) {
      response.status(400).json({
        error: {
          code: "INVALID_CATALOG_INPUT",
          message: "Dữ liệu danh mục hoặc sản phẩm không hợp lệ.",
        },
      });
    } else next(error);
  };
  router.use(malformedId);
  return router;
}
