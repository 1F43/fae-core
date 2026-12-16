/** Calculates key and range selections. */

export function selectKey<K>(
  current: ReadonlySet<K>,
  key: K,
  { multiple, toggle }: { multiple: boolean; toggle: boolean },
): Set<K> {
  if (!toggle) return new Set([key]);
  if (!multiple) return current.has(key) ? new Set<K>() : new Set([key]);
  const next = new Set(current);
  if (current.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** Iterate only the affected interval. Returning undefined skips an ineligible item. */
export function selectRange<K>(
  from: number,
  to: number,
  keyAt: (index: number) => K | undefined,
  retain?: ReadonlySet<K>,
): Set<K> {
  const next = new Set(retain);
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 || to < 0) return next;
  const last = Math.max(from, to);
  for (let index = Math.min(from, to); index <= last; index++) {
    const key = keyAt(index);
    if (key !== undefined) next.add(key);
  }
  return next;
}
