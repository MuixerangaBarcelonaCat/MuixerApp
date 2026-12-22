/** «1 de 2» for each item whose key repeats, null for the rest: tells equal names apart. */
export function repeatedOrdinals<T>(
  items: T[],
  keyOf: (item: T) => string,
): (string | null)[] {
  const keys = items.map(keyOf);
  return keys.map((key, index) => {
    const total = keys.filter((k) => k === key).length;
    if (total < 2) return null;
    const position = keys.slice(0, index + 1).filter((k) => k === key).length;
    return `${position} de ${total}`;
  });
}
