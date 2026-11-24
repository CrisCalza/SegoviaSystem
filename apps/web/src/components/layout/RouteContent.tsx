import { Outlet } from 'react-router';
import { useFirstAppearance } from '@/components/ui';

/**
 * The page under the layout. AppLayout keys it by pathname, so it mounts again only when the
 * route changes: query-string changes (filters, search, tab, sort, page) never replay this.
 * The content fades in (160 ms, never blocking navigation) and the page's blocks rise in
 * staggered during the first 520 ms of the visit.
 */
export function RouteContent() {
  const entering = useFirstAppearance(true);
  return (
    <div data-testid="route-content" className={entering ? 'animate-route page-enter' : undefined}>
      <Outlet />
    </div>
  );
}
