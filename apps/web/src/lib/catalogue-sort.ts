/**
 * Catalogue sort options — the vocabulary shared by the filter bar and the
 * query that serves it.
 *
 * Deliberately its OWN module rather than living in `queries/catalogue.ts`:
 * that file is `server-only`, and importing a constant from it into the client
 * filter bar drags `strapi.ts`, `auth.ts` and `env.ts` into the browser bundle.
 * The build refuses it, which is exactly what `server-only` is for — but the
 * fix is to put shared vocabulary somewhere both sides may read.
 */
export type CatalogueSort = "newest" | "name" | "students" | "starting";

export const CATALOGUE_SORTS: readonly CatalogueSort[] = [
  "newest",
  "name",
  "students",
  "starting",
];

export const CATALOGUE_SORT_LABEL: Record<CatalogueSort, string> = {
  newest: "Newest first",
  name: "Name (A–Z)",
  students: "Most students",
  starting: "Starting soonest",
};

export function isCatalogueSort(value: unknown): value is CatalogueSort {
  return typeof value === "string" && (CATALOGUE_SORTS as readonly string[]).includes(value);
}
