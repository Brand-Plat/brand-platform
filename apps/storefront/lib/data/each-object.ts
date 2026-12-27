export function eachObject(value: unknown, see: (object: Record<string, unknown>) => void): void {
  if (Array.isArray(value)) {
    for (const item of value) eachObject(item, see);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const object = value as Record<string, unknown>;
  see(object);
  for (const inner of Object.values(object)) eachObject(inner, see);
}
