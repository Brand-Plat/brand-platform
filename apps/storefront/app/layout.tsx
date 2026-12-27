import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/brand-theme.css';
import '@/styles/design-system.css';
import '@/styles/pieces.css';
import '@/styles/dialogs.css';
import '@/styles/cards.css';
import '@/styles/loader.css';
import '@/styles/header.css';
import '@/styles/hero.css';
import '@/styles/hero-nav.css';
import '@/styles/home.css';
import '@/styles/creators.css';
import '@/styles/footer.css';
import '@/styles/cookies.css';
import '@/styles/product.css';
import '@/styles/listing.css';
import '@/styles/brand.css';
import '@/styles/bag.css';
import '@/styles/ticket.css';
import CookieBanner from '@/components/site/cookie-banner';
import FavouriteSignIn from '@/components/site/favourite-sign-in';
import SelectBoard from '@/components/site/select-board';
import SelectMenus from '@/components/site/select-menus';
import { SiteCopyProvider } from '@/components/site/site-copy';
import SitePreloader from '@/components/site/site-preloader';
import StoryOpener from '@/components/site/story-opener';
import { getSiteCopy } from '@/lib/data/site-copy';
import { getStoryIds } from '@/lib/data/stories';
import { getStorySponsors } from '@/lib/data/templates';

const SKIP_INTRO = `(function(){try{
var KEY="intro-inside",e=performance.getEntriesByType("navigation")[0],type=e?e.type:"navigate",left=0,same=false;
try{left=+sessionStorage.getItem(KEY)||0;sessionStorage.removeItem(KEY)}catch(x){}
try{same=new URL(document.referrer).origin===location.origin}catch(x){}
if(type!=="reload"&&(type==="back_forward"||same||Date.now()-left<60000||location.hash||new URLSearchParams(location.search).has("skipIntro")))document.documentElement.dataset.skipPreloader="1";
addEventListener("click",function(c){var a=c.target.closest&&c.target.closest("a[href]");if(a&&a.origin===location.origin&&!a.target&&!c.ctrlKey&&!c.metaKey&&!c.shiftKey)try{sessionStorage.setItem(KEY,Date.now())}catch(x){}},true);
}catch(x){}})()`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          href="/fonts/host-grotesk/host-grotesk-latin-wght-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script of ours, with no value from outside in it. */}
        {/* biome-ignore lint/style/useNamingConvention: React fixes the name __html */}
        <script id="preloader-skip" dangerouslySetInnerHTML={{ __html: SKIP_INTRO }} />
      </head>
      <body>
        <SiteCopyProvider copy={getSiteCopy()}>
          <FavouriteSignIn />
          <StoryOpener savedIds={getStoryIds()} sponsors={getStorySponsors()} />
          <CookieBanner />
          <SelectMenus />
          <SelectBoard />
          <SitePreloader />
          {children}
        </SiteCopyProvider>
      </body>
    </html>
  );
}
