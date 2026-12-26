import AppInstallBanner from '@/components/layout/app-install-banner';
import PhoneCategoryRow from '@/components/layout/phone-category-row';
import { appBannerClosed, getDevice } from '@/lib/auth/device';
import { withSiteHrefs } from '@/lib/data/links';
import phoneCategories from '@/seed/navigation/phone-categories.json';

export async function PhoneAppBanner() {
  const { phone } = await getDevice();
  if (!phone || (await appBannerClosed())) return null;
  return <AppInstallBanner />;
}

export async function PhoneAreas({ shop, active }: { shop: keyof typeof phoneCategories; active: string }) {
  const { phone } = await getDevice();
  if (!phone) return null;
  return <PhoneCategoryRow items={withSiteHrefs(phoneCategories[shop])} active={active} />;
}
