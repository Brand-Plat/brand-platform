import { redirect } from 'next/navigation';
import { isSignedIn, signInHref } from '@/lib/auth/session';

export default async function Returns() {
  redirect((await isSignedIn()) ? '/returns/' : signInHref('/myaccount/returns/'));
}
