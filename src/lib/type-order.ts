/** Transaction types in A to Z order, for pick lists and tables (the owner's
 *  ask, 2026-12-31). For display only: the stored order (sort_order) still
 *  decides which type an entry falls back to (investor-write.ts, the project
 *  book's edit form), so never sort the list those lookups read.
 *  Plain lower-case comparison, so the server and the browser always agree. */
export function typesAtoZ<T extends { name: string }>(types: readonly T[]): T[] {
  return [...types].sort((a, b) => {
    const x = a.name.trim().toLowerCase();
    const y = b.name.trim().toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });
}
