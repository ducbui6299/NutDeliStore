// Read-only query-plan observations against the caller's isolated test fixture.
import { MongoClient } from "mongodb";
if (!/^nutdeli_test(?:_|$)/.test(process.env.MONGODB_DB ?? ""))
  throw new Error("An isolated test database is required");
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
try {
  const products = client.db(process.env.MONGODB_DB).collection("products");
  const sample = await products.findOne(
    { status: "published" },
    { projection: { categoryId: 1 } },
  );
  if (!sample) throw new Error("Seed published test Products before measuring");
  console.log(
    JSON.stringify({
      fixture: await products.countDocuments(),
      published: await products.countDocuments({ status: "published" }),
    }),
  );
  const projection = {
    _id: 1,
    name: 1,
    categoryId: 1,
    priceFrom: 1,
    thumbnailId: 1,
    gallery: {
      $filter: {
        input: "$gallery",
        as: "image",
        cond: { $eq: ["$$image.id", "$thumbnailId"] },
      },
    },
  };
  const shapes = [
    ["global-newest", {}, { createdAt: -1, _id: -1 }, 0],
    [
      "category-newest",
      { categoryId: sample.categoryId },
      { createdAt: -1, _id: -1 },
      0,
    ],
    ["global-price-asc", {}, { priceFrom: 1, _id: 1 }, 0],
    ["global-price-desc", {}, { priceFrom: -1, _id: -1 }, 0],
    [
      "category-price-desc",
      { categoryId: sample.categoryId },
      { priceFrom: -1, _id: -1 },
      0,
    ],
    [
      "range-newest",
      { priceFrom: { $gte: 15000, $lte: 25000 } },
      { createdAt: -1, _id: -1 },
      0,
    ],
    [
      "literal-name",
      { name: { $regex: "Hạt", $options: "i" } },
      { createdAt: -1, _id: -1 },
      0,
    ],
    [
      "combined",
      {
        categoryId: sample.categoryId,
        name: { $regex: "Hạt", $options: "i" },
        priceFrom: { $gte: 15000, $lte: 25000 },
      },
      { priceFrom: -1, _id: -1 },
      0,
    ],
    ["deeper-price-page5", {}, { priceFrom: 1, _id: 1 }, 80],
  ];
  function summarize(explain) {
    const indexes = new Set(),
      stages = new Set();
    function walk(value) {
      if (!value || typeof value !== "object") return;
      if (typeof value.indexName === "string") indexes.add(value.indexName);
      if (typeof value.stage === "string") stages.add(value.stage);
      for (const child of Object.values(value)) walk(child);
    }
    // Inspect only the winning plan and actual execution, never rejected candidate indexes.
    walk(explain.queryPlanner?.winningPlan);
    walk(explain.executionStats?.executionStages);
    for (const stage of explain.stages ?? [])
      if (stage.$cursor) {
        walk(stage.$cursor.queryPlanner?.winningPlan);
        walk(stage.$cursor.executionStats?.executionStages);
      }
    const stats =
      explain.executionStats ??
      explain.stages?.find((stage) => stage.$cursor)?.$cursor.executionStats;
    return {
      indexes: [...indexes],
      stages: [...stages],
      keysExamined: stats?.totalKeysExamined,
      documentsExamined: stats?.totalDocsExamined,
      returned: stats?.nReturned,
    };
  }
  for (const [name, criteria, sort, skip] of shapes) {
    const filter = { status: "published", ...criteria };
    const items = await products
      .find(filter, { projection })
      .sort(sort)
      .skip(skip)
      .limit(20)
      .explain("executionStats");
    const count = await products
      .aggregate([{ $match: filter }, { $count: "total" }])
      .explain("executionStats");
    console.log(
      JSON.stringify({
        name,
        items: summarize(items),
        count: summarize(count),
      }),
    );
  }
} finally {
  await client.close();
}
