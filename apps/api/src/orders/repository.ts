import { ObjectId, type ClientSession, type Db } from "mongodb";
import type { OrderReceipt, QuoteLine } from "@nutdeli/contracts";
import type { ProductDocument } from "../catalog/repository.js";
export interface OrderDocument extends Omit<
  OrderReceipt,
  "createdAt" | "lines"
> {
  _id: ObjectId;
  createdAt: Date;
  updatedAt: Date;
  lines: (QuoteLine & { stockTrackedQuantity: number })[];
  attemptKey: string;
  requestDigest: string;
  receiptSecretHash: string;
}
export function orderRepository(database: Db) {
  const orders = database.collection<OrderDocument>("orders");
  let indexes: Promise<unknown> | undefined;
  return {
    async ensureIndexes() {
      indexes ??= orders
        .createIndexes([
          {
            key: { attemptKey: 1 },
            unique: true,
            name: "unique_purchase_attempt",
          },
          { key: { code: 1 }, unique: true, name: "unique_order_code" },
          { key: { createdAt: -1, _id: -1 }, name: "orders_newest" },
        ])
        .catch((error) => {
          indexes = undefined;
          throw error;
        });
      await indexes;
    },
    findAttempt: (attemptKey: string, session?: ClientSession) =>
      orders.findOne({ attemptKey }, session ? { session } : {}),
    findCode: (code: string) => orders.findOne({ code }),
    async transaction<T>(work: (session: ClientSession) => Promise<T>) {
      const session = database.client.startSession();
      try {
        return await session.withTransaction(() => work(session), {
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority" },
          readPreference: "primary",
        });
      } finally {
        await session.endSession();
      }
    },
    async deduct(line: QuoteLine, session: ClientSession) {
      const result = await database
        .collection<ProductDocument>("products")
        .updateOne(
          {
            _id: new ObjectId(line.productId),
            status: "published",
            variants: {
              $elemMatch: {
                id: line.variantId,
                active: true,
                mode: "in-stock",
                inventoryBalance: { $gte: line.quantity },
              },
            },
          },
          {
            $inc: {
              "variants.$.inventoryBalance": -line.quantity,
              revision: 1,
            },
            $set: { updatedAt: new Date() },
          },
          { session },
        );
      return result.matchedCount === 1;
    },
    insert: (order: OrderDocument, session: ClientSession) =>
      orders.insertOne(order, { session }),
  };
}
