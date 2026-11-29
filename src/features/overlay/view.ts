import { groupCodes, type CodeGroup } from '../code-groups';
import { splitUrl, toDisplay, type DisplayText } from '../readable-text';
import type { Translate } from '../../shared/i18n';
import type { ScanEntry, SourceError, SourceRef } from '../../shared/types';
import { copyButton } from './copy-button';
import { keyOf } from './dedupe';
import { overlayStyles } from './overlay-styles';
import { resizeFromDrag } from './resize';
import { isVisible, type OverlayState, type UiAction } from './state';

export interface OverlayViewDeps {
  readonly document: Document;
  readonly t: Translate;
  readonly copy: (text: string) => Promise<void>;
  readonly dispatch: (action: UiAction) => void;
}

export interface OverlayView {
  render(state: OverlayState): void;
  /** The closed shadow root, unreachable from the page; exposed for tests. */
  shadowRoot(): ShadowRoot | null;
}

// - Decoded content is attacker-controlled: it is only ever assigned through
//   textContent, never parsed as HTML.
// - The panel, badge and list nodes persist across renders and rows are cached
//   per entry, so streaming updates keep the list's scroll position, a running
//   drag, the badge's one-time pulse and in-progress "Copied" feedback.
export function createOverlayView(deps: OverlayViewDeps): OverlayView {
  const { document: doc, t } = deps;
  let host: HTMLElement | null = null;
  let root: ShadowRoot | null = null;
  const rows = new WeakMap<ScanEntry, HTMLElement>();

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const button = (className: string, text: string, title: string, action: () => UiAction): HTMLButtonElement => {
    const b = el('button', className, text);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.addEventListener('click', () => deps.dispatch(action()));
    return b;
  };

  const sourceLabel = (s: SourceRef): string => {
    if (s.kind === 'inline') return s.name ? `${t('inlineImage')} (${s.name})` : t('inlineImage');
    return s.page === undefined ? s.name : t('sourceWithPage', s.name, s.page);
  };

  const valueNode = (display: DisplayText): HTMLElement => {
    const value = el('span', 'value');
    value.title = display.text;
    const url = display.kind === 'url' ? splitUrl(display.text) : null;
    if (url) value.append(url.beforeHost, el('b', undefined, url.host), url.afterHost);
    else value.textContent = display.text;
    return value;
  };

  // Where a code was found matters more to users than what it says, so the
  // location leads and the value is a muted, truncated second line.
  const row = (entry: ScanEntry): HTMLElement => {
    const cached = rows.get(entry);
    if (cached) return cached;
    const display = toDisplay(entry);
    const sources = entry.sources.map(sourceLabel);
    const firstSource = sources[0] ?? '';
    const location = el('div', 'location', sources.length > 1 ? t('sourceMore', firstSource, sources.length - 1) : firstSource);
    location.title = sources.join('\n');
    const detail = el('div', 'detail');
    detail.append(el('span', 'format', t(`format${entry.format}`)));
    if (display.kind === 'binary') detail.append(el('span', 'tag', t('binaryTag')));
    detail.append(valueNode(display));
    const actions = el('div', 'actions');
    actions.append(copyButton(doc, t, deps.copy, display.copy));
    if (display.hri !== null) actions.append(copyButton(doc, t, deps.copy, display.hri, 'copyAsHri'));
    const entryNode = el('div', 'entry');
    entryNode.append(location, detail, actions);
    rows.set(entry, entryNode);
    return entryNode;
  };

  const groupNode = (group: CodeGroup, expanded: readonly string[]): HTMLElement => {
    const li = el('li', 'group');
    li.append(row(group.entry));
    const count = group.included.length;
    if (count === 0) return li;
    const key = keyOf(group.entry);
    const open = expanded.includes(key);
    const label = count === 1 ? t('includedCodesOne') : t('includedCodesOther', count);
    const toggle = button('included-toggle', `${open ? '▾' : '▸'} ${label}`, label, () => ({ type: 'toggle-group', key }));
    toggle.setAttribute('aria-expanded', String(open));
    li.append(toggle);
    if (open) {
      const included = el('ul', 'included');
      included.append(...group.included.map(e => { const item = el('li'); item.append(row(e)); return item; }));
      li.append(included);
    }
    return li;
  };

  const errorText = (e: SourceError): string => {
    const label = sourceLabel(e.source);
    const d = e.detail ?? {};
    switch (e.reason) {
      case 'too-large':
        return d.sizeMB !== undefined && d.limitMB !== undefined ? t('errorTooLarge', label, d.sizeMB, d.limitMB) : t('errorGeneric', label);
      case 'timeout':
        return d.seconds !== undefined ? t('errorTimeout', label, d.seconds) : t('errorGeneric', label);
      case 'page-limit':
        return d.scanned !== undefined && d.total !== undefined ? t('errorPageLimit', label, d.scanned, d.total) : t('errorGeneric', label);
      case 'encrypted-pdf':
        return t('errorEncryptedPdf', label);
      case 'unsupported-type':
        return t('errorUnsupportedType', label);
      case 'unreadable':
        return t('errorUnreadable', label);
    }
  };

  const countLabel = (n: number) => (n === 1 ? t('codesCountOne') : t('codesCountOther', n));

  const badge = button('badge', '', t('restore'), () => ({ type: 'restore' }));

  const count = el('span', 'count');
  const spinner = el('span', 'spinner');
  spinner.setAttribute('role', 'status');
  spinner.setAttribute('aria-label', t('scanning'));
  const header = el('header');
  header.append(el('span', 'icon', '▦'), count, spinner, button('minimize', '–', t('minimize'), () => ({ type: 'minimize' })));
  const list = el('ol', 'list');
  const errors = el('ul', 'errors');
  const handle = el('div', 'resize-handle');
  handle.title = t('resize');
  const panel = el('section', 'panel');
  panel.setAttribute('aria-label', t('overlayLabel'));
  panel.append(header, list, errors, handle);

  handle.addEventListener('pointerdown', down => {
    down.preventDefault();
    const rect = panel.getBoundingClientRect();
    const start = { width: rect.width, height: rect.height };
    const win = doc.defaultView;
    const move = (e: PointerEvent) => {
      const viewport = { width: win?.innerWidth ?? Infinity, height: win?.innerHeight ?? Infinity };
      deps.dispatch({ type: 'resize', size: resizeFromDrag(start, { dx: e.clientX - down.clientX, dy: e.clientY - down.clientY }, viewport) });
    };
    const stop = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', stop);
      handle.removeEventListener('pointercancel', stop);
    };
    handle.setPointerCapture?.(down.pointerId);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  });

  const style = el('style', undefined, overlayStyles);

  const updateBadge = (s: OverlayState, groups: number) => {
    const found = s.entries.length > 0;
    badge.textContent = found ? `▦ ${groups}` : '▦ !';
    badge.classList.toggle('found', found);
    badge.title = found ? t('restore') : t('restoreErrors');
    badge.setAttribute('aria-label', badge.title);
  };

  const updatePanel = (s: OverlayState, groups: readonly CodeGroup[]) => {
    count.textContent = countLabel(groups.length);
    spinner.hidden = s.phase !== 'scanning';
    list.replaceChildren(...groups.map(g => groupNode(g, s.expanded)));
    errors.replaceChildren(...s.errors.map(e => el('li', 'error', errorText(e))));
    errors.hidden = s.errors.length === 0;
    panel.classList.toggle('sized', s.size !== null);
    panel.style.width = s.size ? `${s.size.width}px` : '';
    panel.style.height = s.size ? `${s.size.height}px` : '';
  };

  const mount = (): ShadowRoot => {
    if (root) return root;
    host = doc.createElement('qr-scanner-overlay');
    host.style.cssText = 'position: fixed; top: 8px; right: 8px; z-index: 2147483647;';
    root = host.attachShadow({ mode: 'closed' });
    doc.documentElement.append(host);
    return root;
  };

  return {
    render(state) {
      if (!isVisible(state)) {
        host?.remove();
        host = null;
        root = null;
        return;
      }
      const groups = groupCodes(state.entries);
      updateBadge(state, groups.length);
      updatePanel(state, groups);
      const target = mount();
      const content = state.minimized ? badge : panel;
      if (target.lastChild !== content) target.replaceChildren(style, content);
    },
    shadowRoot: () => root,
  };
}
