import type { PostgrestError } from "@supabase/supabase-js";

// PostgREST caps every response at `max-rows` (1,000 on this project), silently:
// no error, no flag, just the first 1,000 rows. An unbounded `select` therefore
// looks fine until the table outgrows the cap, and then rows vanish from every
// list and picker that reads it — a contact added today was missing from the
// deal form's contact dropdown for exactly this reason.
const PAGE_SIZE = 1000;

interface RangeQuery<T> extends PromiseLike<{ data: T[] | null; error: PostgrestError | null }> {
  range(from: number, to: number): RangeQuery<T>;
}

/**
 * Reads every row a query matches by walking it in pages.
 *
 * The query MUST have a deterministic order: page boundaries are only stable if
 * the sort is total. Ordering by a nullable column alone is not — thousands of
 * rows tie on NULL, and ties can repeat or skip rows across pages. End the
 * order chain with a unique column (`id`).
 */
export async function fetchAllRows<T>(query: RangeQuery<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return rows;
}
