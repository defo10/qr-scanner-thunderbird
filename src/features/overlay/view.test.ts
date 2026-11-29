// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { aDecodedCode, anEPrescriptionCode, anEPrescriptionUrl, anOverlay, codesFrom } from '../../../tests/helpers/builders';

describe('overlay badge', () => {
  it('starts minimized at the top right, as a highlighted badge with the number of codes', () => {
    const overlay = anOverlay();

    overlay.send({ type: 'scan-started', sourceCount: 1 }, codesFrom('label.png', aDecodedCode({ text: 'A' }), aDecodedCode({ text: 'B' })));

    const badge = overlay.root()?.querySelector('.badge');
    expect(overlay.host()?.getAttribute('style')).toContain('right: 8px');
    expect(overlay.entries()).toEqual([]);
    expect(badge?.textContent).toBe('▦ 2');
    expect(badge?.classList.contains('found')).toBe(true);
  });

  it('stays neutral and shows "!" when sources failed but nothing was found', () => {
    const overlay = anOverlay();

    overlay.send({ type: 'source-error', source: { kind: 'attachment', name: 'broken.png', partName: '1.2' }, reason: 'unreadable' });

    const badge = overlay.root()?.querySelector('.badge');
    expect(badge?.textContent).toBe('▦ !');
    expect(badge?.classList.contains('found')).toBe(false);
    expect(badge?.getAttribute('title')).toBe('Show scan problems');
  });

  it('keeps the same badge element while more codes stream in, so its pulse plays only once', () => {
    const overlay = anOverlay();
    overlay.send(codesFrom('label.png', aDecodedCode({ text: 'A' })));
    const first = overlay.root()?.querySelector('.badge');

    overlay.send(codesFrom('scan.png', aDecodedCode({ text: 'B' })));

    expect(overlay.root()?.querySelector('.badge')).toBe(first);
    expect(first?.textContent).toBe('▦ 2');
  });

  it('never renders anything for a scan without results', () => {
    const overlay = anOverlay();

    overlay.send({ type: 'scan-started', sourceCount: 3 }, { type: 'scan-finished' });

    expect(overlay.host()).toBeNull();
  });

  it('opens from the badge and minimizes back to it', () => {
    const overlay = anOverlay();
    overlay.send(codesFrom('label.png', aDecodedCode({ text: 'A' }), aDecodedCode({ text: 'B' })));

    overlay.expand();
    expect(overlay.entries()).toHaveLength(2);

    overlay.click('.minimize');
    expect(overlay.entries()).toEqual([]);
    expect(overlay.root()?.querySelector('.badge')?.textContent).toBe('▦ 2');
  });
});

describe('overlay panel', () => {
  it('leads each row with where the code was found and lists codes in arrival order', () => {
    const overlay = anOverlay();
    overlay.send(codesFrom('label.png', aDecodedCode({ text: 'FIRST' })));
    overlay.send({ type: 'codes', source: { kind: 'attachment', name: 'rezept.pdf', partName: '1.3', page: 2 }, codes: [aDecodedCode({ format: 'QRCode', text: 'SECOND' })] });

    overlay.expand();

    expect(overlay.rows()).toEqual([['label.png', 'FIRST'], ['rezept.pdf · p.2', 'SECOND']]);
    expect([...(overlay.root()?.querySelectorAll('.format') ?? [])].map(f => f.textContent)).toEqual(['Data Matrix', 'QR']);
    expect(overlay.text()).toContain('2 codes');
  });

  it('keeps the full value in the tooltip of the truncated value line', () => {
    const overlay = anOverlay();
    const long = 'X'.repeat(300);
    overlay.send(codesFrom('label.png', aDecodedCode({ text: long })));

    overlay.expand();

    expect(overlay.root()?.querySelector('.value')?.getAttribute('title')).toBe(long);
  });

  it('shows a spinner while scanning and hides it when the scan finishes', () => {
    const overlay = anOverlay();
    overlay.send({ type: 'scan-started', sourceCount: 2 }, codesFrom('label.png', aDecodedCode()));
    overlay.expand();

    const spinner = overlay.root()?.querySelector('[role=status]');
    expect(spinner?.getAttribute('aria-label')).toBe('Scanning…');
    expect(spinner?.hasAttribute('hidden')).toBe(false);

    overlay.send({ type: 'scan-finished' });
    expect(spinner?.hasAttribute('hidden')).toBe(true);
    expect(overlay.text()).toContain('1 code');
  });

  it('copies the exact raw text of a GS1 code, including the group separator', async () => {
    const overlay = anOverlay();
    const raw = '01040123456789011725123110ABC123\x1D21XYZ789';
    overlay.send(codesFrom('label.png', aDecodedCode({ text: raw, contentKind: 'GS1', symbologyId: ']d2' })));
    overlay.expand();

    overlay.click('.copy');
    await Promise.resolve();

    expect(overlay.clipboard).toEqual([raw]);
    expect(overlay.root()?.querySelector('.copy')?.textContent).toBe('Copied ✓');
  });

  it('shows a failure on the button when the clipboard rejects the write', async () => {
    const overlay = anOverlay({ clipboardFails: true });
    overlay.send(codesFrom('label.png', aDecodedCode()));
    overlay.expand();

    overlay.click('.copy');
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(overlay.clipboard).toEqual([]);
    expect(overlay.root()?.querySelector('.copy')?.textContent).toBe('Copy failed');
  });

  it('shows a failure on the button when the clipboard throws right away', async () => {
    const overlay = anOverlay({ clipboardThrows: true });
    overlay.send(codesFrom('label.png', aDecodedCode()));
    overlay.expand();

    overlay.click('.copy');
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(overlay.root()?.querySelector('.copy')?.textContent).toBe('Copy failed');
  });

  it('renders a URL as plain text with its host in bold', () => {
    const overlay = anOverlay();
    overlay.send(codesFrom('flyer.png', aDecodedCode({ format: 'QRCode', text: 'https://bank.example@evil.example/login' })));

    overlay.expand();

    const value = overlay.root()?.querySelector('.value');
    expect(value?.querySelector('a')).toBeNull();
    expect(value?.querySelector('b')?.textContent).toBe('evil.example');
    expect(value?.textContent).toBe('https://bank.example@evil.example/login');
  });

  it('renders markup inside a code as literal text', () => {
    const overlay = anOverlay();
    const payload = '<img src=x onerror="alert(1)">';
    overlay.send(codesFrom('label.png', aDecodedCode({ text: payload })));

    overlay.expand();

    expect(overlay.root()?.querySelector('img')).toBeNull();
    expect(overlay.root()?.querySelector('.value')?.textContent).toBe(payload);
  });

  it('shows a GS1 code as HRI and offers Copy as HRI next to the raw Copy', async () => {
    const overlay = anOverlay();
    const raw = '01040123456789011725123110ABC123\x1D21XYZ789';
    overlay.send(codesFrom('label.png', aDecodedCode({ text: raw, contentKind: 'GS1', symbologyId: ']d2' })));
    overlay.expand();

    const buttons = [...(overlay.root()?.querySelectorAll('.copy') ?? [])] as HTMLElement[];
    buttons[0]?.click();
    buttons[1]?.click();
    await Promise.resolve();

    expect(overlay.root()?.querySelector('.value')?.textContent).toBe('(01)04012345678901(17)251231(10)ABC123(21)XYZ789');
    expect(buttons.map(b => b.textContent)).toEqual(['Copied ✓', 'Copied ✓']);
    expect(overlay.clipboard).toEqual([raw, '(01)04012345678901(17)251231(10)ABC123(21)XYZ789']);
  });

  it('shows a binary code as Base64 with a binary tag and copies the Base64', async () => {
    const overlay = anOverlay();
    overlay.send(codesFrom('blob.png', aDecodedCode({ text: '\x00\x01ÿ', bytesB64: 'AAH/', contentKind: 'Binary' })));
    overlay.expand();

    overlay.click('.copy');
    await Promise.resolve();

    expect(overlay.root()?.querySelector('.tag')?.textContent).toBe('binary');
    expect(overlay.root()?.querySelector('.value')?.textContent).toBe('AAH/');
    expect(overlay.root()?.querySelectorAll('.copy')).toHaveLength(1);
    expect(overlay.clipboard).toEqual(['AAH/']);
  });

  it('shows a code found in several places once, with "+N more" and all sources in the tooltip', () => {
    const overlay = anOverlay();
    const code = aDecodedCode({ text: 'SAME' });
    overlay.send(
      codesFrom('scan.png', code),
      { type: 'codes', source: { kind: 'attachment', name: 'label.pdf', partName: '1.3', page: 3 }, codes: [code] },
    );

    overlay.expand();

    const location = overlay.root()?.querySelector('.location');
    expect(overlay.entries()).toHaveLength(1);
    expect(location?.textContent).toBe('scan.png +1 more');
    expect(location?.getAttribute('title')).toBe('scan.png\nlabel.pdf · p.3');
  });

  it('lists scan errors below the codes, with the limit in the error line', () => {
    const overlay = anOverlay();
    overlay.send(
      { type: 'scan-started', sourceCount: 2 },
      { type: 'source-error', source: { kind: 'attachment', name: 'big-scan.pdf', partName: '1.2' }, reason: 'too-large', detail: { sizeMB: 14, limitMB: 10 } },
      { type: 'source-error', source: { kind: 'attachment', name: 'label.pdf', partName: '1.3' }, reason: 'timeout', detail: { seconds: 30 } },
      { type: 'scan-finished' },
    );

    overlay.expand();

    expect([...(overlay.root()?.querySelectorAll('.error') ?? [])].map(e => e.textContent)).toEqual([
      'big-scan.pdf — skipped (14 MB > 10 MB limit)',
      'label.pdf — timed out after 30 s',
    ]);
  });
});

describe('aggregate codes in the overlay', () => {
  const single = (n: number) => anEPrescriptionCode(anEPrescriptionUrl(n));
  const collective = anEPrescriptionCode(anEPrescriptionUrl(1), anEPrescriptionUrl(2), anEPrescriptionUrl(3));

  it('shows only the collective code, with its single codes collapsed under it', () => {
    const overlay = anOverlay();
    overlay.send(codesFrom('rezept.pdf', single(1), single(2), single(3), collective));

    expect(overlay.root()?.querySelector('.badge')?.textContent).toBe('▦ 1');
    overlay.expand();

    expect(overlay.entries()).toHaveLength(1);
    expect(overlay.root()?.querySelector('.value')?.textContent).toBe(collective.text);
    expect(overlay.root()?.querySelector('.included-toggle')?.textContent).toBe('▸ 3 included codes');
    expect(overlay.text()).toContain('1 code');
  });

  it('lists the included codes, each with its own Copy, once expanded', async () => {
    const overlay = anOverlay();
    overlay.send(codesFrom('rezept.pdf', single(1), single(2), single(3), collective));
    overlay.expand();

    overlay.click('.included-toggle');
    (overlay.root()?.querySelectorAll('.included .copy')[1] as HTMLElement | undefined)?.click();
    await Promise.resolve();

    expect(overlay.root()?.querySelector('.included-toggle')?.textContent).toBe('▾ 3 included codes');
    expect(overlay.entries().map(e => e.querySelector('.value')?.textContent)).toEqual([collective.text, single(1).text, single(2).text, single(3).text]);
    expect(overlay.clipboard).toEqual([single(2).text]);
  });

  it('absorbs single codes found on earlier pages once the collective code arrives', () => {
    const overlay = anOverlay();
    overlay.send({ type: 'codes', source: { kind: 'attachment', name: 'rezept.pdf', partName: '1.2', page: 1 }, codes: [single(1), single(2)] });
    overlay.expand();
    expect(overlay.entries()).toHaveLength(2);

    overlay.send({ type: 'codes', source: { kind: 'attachment', name: 'rezept.pdf', partName: '1.2', page: 2 }, codes: [anEPrescriptionCode(anEPrescriptionUrl(1), anEPrescriptionUrl(2))] });

    expect(overlay.rows()).toEqual([['rezept.pdf · p.2', anEPrescriptionCode(anEPrescriptionUrl(1), anEPrescriptionUrl(2)).text]]);
    expect(overlay.root()?.querySelector('.included-toggle')?.textContent).toBe('▸ 2 included codes');
  });
});

describe('resizing the overlay panel', () => {
  it('takes the dragged size from the bottom-left handle', () => {
    const overlay = anOverlay();
    overlay.send(codesFrom('label.png', aDecodedCode()));
    overlay.expand();
    const panel = overlay.root()?.querySelector('.panel') as HTMLElement;
    panel.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect;
    const handle = overlay.root()?.querySelector('.resize-handle') as HTMLElement;

    handle.dispatchEvent(new PointerEvent('pointerdown', { clientX: 500, clientY: 300, pointerId: 1 }));
    handle.dispatchEvent(new PointerEvent('pointermove', { clientX: 400, clientY: 350, pointerId: 1 }));
    handle.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));

    expect(panel.style.width).toBe('400px');
    expect(panel.style.height).toBe('250px');
  });

  it('gives the next message a fresh, content-sized panel', () => {
    const resized = anOverlay();
    resized.send(codesFrom('label.png', aDecodedCode()));
    resized.expand();
    const handle = resized.root()?.querySelector('.resize-handle') as HTMLElement;
    handle.dispatchEvent(new PointerEvent('pointerdown', { clientX: 500, clientY: 300, pointerId: 1 }));
    handle.dispatchEvent(new PointerEvent('pointermove', { clientX: 300, clientY: 500, pointerId: 1 }));

    const next = anOverlay();
    next.send(codesFrom('label.png', aDecodedCode()));
    next.expand();

    const panel = next.root()?.querySelector('.panel') as HTMLElement;
    expect(panel.style.width).toBe('');
    expect(panel.style.height).toBe('');
  });
});
