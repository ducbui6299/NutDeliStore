# Mantine UI with bounded backend lists and targeted virtualization

NutDeli uses Mantine Core/Hooks/Form, CSS Modules and a shared green/cream
theme across storefront and admin, adding compatible Carousel/Embla for
the gallery. The owner prioritizes free ready-made components and less
UI assembly. Mantine provides a coordinated component/form system; the
tradeoff is its provider/style setup and component API conventions.
shadcn/ui offers greater local component ownership but more composition;
MUI is viable but its advanced grid editions introduce licensing choices.

Search, filtering, sorting and pagination belong to Express/MongoDB.
Numbered pages use finite limits: defaults 24 storefront/50 admin, maximum
100 per request. Missing limit uses a default; invalid explicit limits,
including zero, are rejected. A limit is a ceiling, so 10 matches with
limit 20 succeed, as do empty results and short last pages.

Use react-virtuoso for larger admin tables and ordinary bounded storefront
grids initially. Virtualization reduces mounted DOM rows; it does not
replace backend pagination or justify downloading entire collections.
Numbered pages fit the current navigation model; deep-offset performance
may justify cursor paging later, based on query evidence. Verify initial
SSR, hydration, row actions, focus and empty/short-page behavior when
implementing; no package versions or performance benchmarks are implied.

Research evidence: [UI libraries](../../.scratch/shop-mvp/ui-library-research.md)
and [list performance](../../.scratch/shop-mvp/list-performance-research.md).
