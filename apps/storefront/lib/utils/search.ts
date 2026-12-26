export function searchOf(query: Record<string, string | string[] | undefined>): URLSearchParams {
  return new URLSearchParams(
    Object.entries(query).flatMap(([k, v]) =>
      Array.isArray(v) ? v.map((x) => [k, x]) : v === undefined ? [] : [[k, v]],
    ),
  );
}

const TRACKING =
  /^(_.*|utm_.*|mc_.*|gclid|gbraid|wbraid|dclid|gclsrc|gad_.*|fbclid|msclkid|ttclid|twclid|li_fat_id|igshid|igsh|epik|srsltid|wmc|skipIntro)$/i;
export const isTracking = (key: string) => TRACKING.test(key);
