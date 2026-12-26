/** Where each kind of demo media is kept, from SEED_MEDIA_ORIGINS: "img=https://… video=https://…" (docs/product/tasks/T0-017.yaml). */
export const mediaOrigins = (setting = '') =>
  new Map(
    setting
      .split(/\s+/)
      .filter(Boolean)
      .map((pair) => {
        const at = pair.indexOf('=');
        return [pair.slice(0, at), pair.slice(at + 1).replace(/\/*$/, '/')] as const;
      }),
  );
