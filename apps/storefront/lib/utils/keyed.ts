/** The items of a list, each with a key made of what it is called; one that comes again gets a number after its name. */
export function keyed<T>(items: readonly T[], nameOf: (item: T) => string): { key: string; item: T }[] {
  const taken = new Set<string>();
  return items.map((item) => {
    const name = nameOf(item);
    let key = name;
    for (let nth = 2; taken.has(key); nth += 1) key = `${name}~${nth}`;
    taken.add(key);
    return { key, item };
  });
}

/** The places of a row whose items are only told apart by where they stand: 0 up to, and without, `count`. */
export const upTo = (count: number) => Array.from({ length: count }, (_, place) => place);
