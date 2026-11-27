import { useState } from 'react';
import { useLocation } from 'react-router';
import { Button, CloseIcon, MenuIcon, useAnimatedDialog } from '@/components/ui';
import { es } from '@/i18n/es';
import { Brand } from './Brand';
import { NavLinks } from './NavLinks';
import { DeleteSampleVehiclesButton } from './DeleteSampleVehiclesButton';
import { ResetDemoDataButton } from './ResetDemoDataButton';
import { UserBlock } from './UserBlock';

/** Top bar + slide-in drawer for mobile and tablet (< 1024 px). */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  // Slides in from the left (220 ms) and closes through the same 140 ms path as modals.
  const { ref: dialogRef } = useAnimatedDialog(open);
  const { pathname } = useLocation();

  // Close the drawer when the route changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-bg px-4 shadow-card lg:hidden">
        <Brand variant="bar" />
        <Button
          variant="ghost"
          size="sm"
          className="w-touch px-0"
          aria-label={es.nav.openMenu}
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen(true)}
          icon={<MenuIcon size={22} />}
        />
      </header>

      <dialog
        ref={dialogRef}
        id="mobile-nav"
        aria-label={es.nav.mainMenu}
        onCancel={(e) => {
          e.preventDefault();
          setOpen(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="dialog-drawer m-0 h-dvh max-h-none w-[min(320px,85vw)] max-w-none border-r border-border bg-bg p-0 text-fg shadow-modal backdrop:bg-overlay lg:hidden"
      >
        <nav aria-label={es.nav.label} className="flex h-full flex-col gap-6 overflow-y-auto p-4">
          <div className="flex items-center justify-between gap-3">
            <Brand variant="bar" />
            <Button
              variant="ghost"
              size="sm"
              className="w-touch px-0"
              aria-label={es.nav.closeMenu}
              onClick={() => setOpen(false)}
              icon={<CloseIcon size={22} />}
            />
          </div>
          <div className="flex-1">
            <NavLinks onNavigate={() => setOpen(false)} />
          </div>
          <div className="flex flex-col gap-2">
            <ResetDemoDataButton onDone={() => setOpen(false)} />
            <DeleteSampleVehiclesButton onDone={() => setOpen(false)} />
            <UserBlock />
          </div>
        </nav>
      </dialog>
    </>
  );
}
