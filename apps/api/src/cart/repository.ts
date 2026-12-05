import { ObjectId, type Db, type ClientSession } from "mongodb";
import type { ProductDocument } from "../catalog/repository.js";
export function quoteRepository(database: Db) {
  return {
    findPublishedProducts: (ids: string[], session?: ClientSession) =>
      database
        .collection<ProductDocument>("products")
        .find(
          {
            _id: { $in: ids.map((id) => new ObjectId(id)) },
            status: "published",
          },
          {
            projection: { _id: 1, name: 1, variants: 1 },
            ...(session ? { session } : {}),
          },
        )
        .limit(50)
        .toArray(),
  };
}
