import type { ScanEvent } from '../../shared/port-protocol';
import { clampSize } from './resize';
import { initialOverlayState, reduce, type UiAction } from './state';
import { createOverlayView, type OverlayViewDeps } from './view';

export interface Overlay {
  readonly handle: (event: ScanEvent) => void;
  readonly shadowRoot: () => ShadowRoot | null;
}

// The overlay's only mutable state; every change goes through the reducer.
export function mountOverlay(deps: Omit<OverlayViewDeps, 'dispatch'>): Overlay {
  let state = initialOverlayState;
  const dispatch = (e: ScanEvent | UiAction) => {
    state = reduce(state, e);
    view.render(state);
  };
  const view = createOverlayView({ ...deps, dispatch });
  const win = deps.document.defaultView;
  win?.addEventListener('resize', () => {
    if (state.size) dispatch({ type: 'resize', size: clampSize(state.size, { width: win.innerWidth, height: win.innerHeight }) });
  });
  return { handle: dispatch, shadowRoot: () => view.shadowRoot() };
}
