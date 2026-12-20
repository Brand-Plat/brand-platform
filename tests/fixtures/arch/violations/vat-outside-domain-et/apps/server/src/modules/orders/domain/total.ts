export function addVat(santim: bigint): bigint {
  return santim + (santim * 15n) / 100n;
}
