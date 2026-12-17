// Sort full collections before pagination. Preserve server order on ties.
export function recentFirst<T>(
  rows: readonly T[],
  date: (row: T) => string | null | undefined,
): T[] {
  const timestamp = (row: T) => {
    const value = Date.parse(date(row) ?? '');
    return Number.isFinite(value) ? value : -Infinity;
  };
  return [...rows].sort((a, b) => timestamp(b) - timestamp(a));
}
