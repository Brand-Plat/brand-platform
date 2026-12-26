import 'server-only';

import { cookies, headers } from 'next/headers';
import { userAgent } from 'next/server';

export type Device = { phone: boolean };

export async function getDevice(): Promise<Device> {
  const requestHeaders = await headers();
  const agent = userAgent({ headers: requestHeaders });
  const phone = requestHeaders.get('sec-ch-ua-mobile') === '?1' || agent.device.type === 'mobile';
  return { phone };
}

const APP_BANNER_COOKIE = 'app-banner-closed';

export async function appBannerClosed(): Promise<boolean> {
  return (await cookies()).has(APP_BANNER_COOKIE);
}
