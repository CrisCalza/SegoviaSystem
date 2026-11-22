import { Outlet } from 'react-router';
import { Brand } from './Brand';
import { MobileNav } from './MobileNav';
import { NavLinks } from './NavLinks';
import { UserBlock } from './UserBlock';

/**
 * Desktop (≥ 1024 px): fixed 248 px glass sidebar.
 * Mobile & tablet: top bar with a menu button that opens a drawer with the same links.
 */
export function AppLayout() {
  return (
    <div className="min-h-dvh lg:pl-sidebar">
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-accent px-4 py-3 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Saltar al contenido
      </a>

      <aside className="glass fixed inset-y-0 left-0 z-20 hidden w-sidebar flex-col gap-8 border-y-0 border-l-0 p-5 lg:flex">
        <Brand />
        <nav aria-label="Principal" className="flex-1">
          <NavLinks />
        </nav>
        <UserBlock />
      </aside>

      <MobileNav />

      <main
        id="main"
        className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10"
      >
        <Outlet />
      </main>
    </div>
  );
}
