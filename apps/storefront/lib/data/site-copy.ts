import 'server-only';
import { cache } from 'react';
import type { SiteCopy } from '@/components/site/site-copy';
import site from '@/content/site.json';

/** The words used all over the shop (content/site.json), for SiteCopyProvider in the root layout. */
export const getSiteCopy = cache((): SiteCopy => site);
