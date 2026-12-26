/** A picture on the image server at another width ("…?imwidth=693"); without one, at its full size. Others stay as they are. */
export function atWidth(src: string, width?: number): string {
  if (!/^\/media\/img\//.test(src)) return src;
  const base = src.replace(/[?&]imwidth=\d+$/, '');
  return width ? `${base}${base.includes('?') ? '&' : '?'}imwidth=${width}` : base;
}
