import { memo, type ReactNode } from 'react';

/**
 * Renders its children, but stops updating them while `frozen` is true: React keeps showing the
 * last output. Used so a closing dialog keeps its last content during the closing animation even
 * if the parent already cleared the state the content came from.
 */
export const Frozen = memo(
  function Frozen({ children }: { frozen: boolean; children: ReactNode }) {
    return children;
  },
  (_prev, next) => next.frozen,
);
