import { type NextRequest, NextResponse } from 'next/server';
import { newVisit, SHOP_COOKIE, VISIT_COOKIE, VISIT_SECONDS, VISITOR_COOKIE, VISITOR_SECONDS } from '@/lib/utils/visit';

export function proxy(request: NextRequest) {
  const visit = request.cookies.get(VISIT_COOKIE)?.value ?? newVisit(!request.cookies.has(VISITOR_COOKIE));
  request.cookies.set(VISIT_COOKIE, visit);
  const response = NextResponse.next({ request: { headers: request.headers } });
  const cookie = { path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' } as const;
  response.cookies.set({ ...cookie, name: VISIT_COOKIE, value: visit, maxAge: VISIT_SECONDS });
  response.cookies.set({ ...cookie, name: VISITOR_COOKIE, value: '1', maxAge: VISITOR_SECONDS });
  const shop = request.nextUrl.pathname.match(/^\/(women|men|kids)-home$/)?.[1];
  if (shop) response.cookies.set({ ...cookie, name: SHOP_COOKIE, value: shop, maxAge: VISITOR_SECONDS });
  return response;
}

export const config = {
  matcher: ['/', '/women-home', '/men-home', '/kids-home'],
};
