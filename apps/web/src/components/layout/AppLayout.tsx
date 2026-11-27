import { useLocation } from 'react-router';
import { es } from '@/i18n/es';
import { Brand } from './Brand';
import { MobileNav } from './MobileNav';
import { NavLinks } from './NavLinks';
import { DeleteSampleVehiclesButton } from './DeleteSampleVehiclesButton';
import { ResetDemoDataButton } from './ResetDemoDataButton';
import { RouteContent } from './RouteContent';
import { UserBlock } from './UserBlock';

/**
 * Desktop (≥ 1024 px): fixed 248 px white sidebar with the logo on top.
 * Mobile & tablet: top bar with a menu button that opens a drawer with the same links.
 */
export function AppLayout() {
  const { pathname } = useLocation();
  return (
    <div className="min-h-dvh lg:pl-sidebar">
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-primary px-4 py-3 font-semibold text-on-primary focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        {es.app.skipToContent}
      </a>

      <aside className="fixed inset-y-0 left-0 z-20 hidden w-sidebar flex-col gap-6 overflow-y-auto border-r border-border bg-bg px-4 py-5 lg:flex">
        <Brand variant="sidebar" />
        <nav aria-label={es.nav.label} className="flex-1">
          <NavLinks />
        </nav>
        <div className="flex flex-col gap-3">
          <ResetDemoDataButton />
          <DeleteSampleVehiclesButton />
          <UserBlock />
        </div>
      </aside>

      <MobileNav />

      <main
        id="main"
        className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10"
      >
        <RouteContent key={pathname} />
      </main>
    </div>
  );
}
