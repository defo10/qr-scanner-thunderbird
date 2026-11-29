import { mountOverlay } from '../../src/features/overlay';
import type { ScanEvent } from '../../src/shared/port-protocol';
import type { DecodedCode, ScanEntry } from '../../src/shared/types';
import { englishTranslate } from './i18n';
import { createWorkerClient, startScanService, type ScanSettings } from '../../src/features/scan-pipeline';
import { DEFAULT_SETTINGS } from '../../src/features/settings';
import { createTbApi } from '../../src/platform/tb-api';
import { Window } from 'happy-dom';
import { createFakeMessenger, type FakeAttachment, type FakeInlineImage, type FakeMessage } from '../fakes/fake-messenger';
import { createFakeWorkerHost } from '../fakes/fake-worker';
import { fixtureBytes, nodeZxingWasm } from './load-fixture';

export function aMessageWith(...attachments: FakeAttachment[]): FakeMessage {
  return { attachments };
}

/** An HTML message whose body references its inline images by cid:. */
export function anHtmlMessage(html: string, ...inlineImages: FakeInlineImage[]): FakeMessage {
  return { attachments: [], html, inlineImages };
}

export function aCidImage(contentId: string, bytes: Uint8Array, options: { name?: string; listedAsAttachment?: boolean } = {}): FakeInlineImage {
  return { name: options.name ?? `${contentId}.png`, contentType: 'image/png', bytes, contentId, listedAsAttachment: options.listedAsAttachment ?? false };
}

export function aDataUri(bytes: Uint8Array, mime = 'image/png'): string {
  return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
}

export function anImageAttachment(name: string, bytes: Uint8Array, contentType = 'image/png'): FakeAttachment {
  return { name, contentType, bytes };
}

/** An attachment Thunderbird reports with the given size, whatever its actual bytes. */
export function reportedAsMegabytes(attachment: FakeAttachment, megabytes: number): FakeAttachment {
  return { ...attachment, reportedSize: megabytes * 1024 * 1024 };
}

export function aFileAttachment(name: string, contentType: string, bytes: Uint8Array = new TextEncoder().encode('not an image')): FakeAttachment {
  return { name, contentType, bytes };
}

export function fixture(name: string): Uint8Array {
  return fixtureBytes(name);
}

/** A PNG signature followed by bytes that are not a valid PNG header. */
export function corruptPng(): Uint8Array {
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode('definitely not IHDR')]);
}

/** A background scan service wired to a fake messenger and an in-process worker. */
export const defaultScanSettings: ScanSettings = DEFAULT_SETTINGS;

export function aRunningScanService(options: { settings?: ScanSettings; hangOnJob?: number } = {}) {
  let settings = options.settings ?? defaultScanSettings;
  let wasmLoads = 0;
  const mail = createFakeMessenger();
  const workers = createFakeWorkerHost(options.hangOnJob === undefined ? {} : { hangOnJob: options.hangOnJob });
  const loadWasm = () => { wasmLoads++; return nodeZxingWasm(); };
  const worker = createWorkerClient({ spawn: workers.spawn, loadWasm });
  // happy-dom's types differ slightly from lib.dom's, the behavior does not.
  const htmlParser = new new Window().DOMParser() as unknown as DOMParser;
  const settingsListeners: (() => void)[] = [];
  startScanService({
    tb: createTbApi(mail.messenger),
    worker,
    htmlParser,
    settings: () => Promise.resolve(settings),
    onSettingsChanged: listener => settingsListeners.push(listener),
  });
  return {
    mail,
    workers,
    wasmLoads: () => wasmLoads,
    changeSettings: (next: ScanSettings) => {
      settings = next;
      settingsListeners.forEach(l => l());
    },
  };
}

export function aDecodedCode(overrides: Partial<DecodedCode> = {}): DecodedCode {
  const text = overrides.text ?? 'HELLO-DATAMATRIX-123';
  return {
    format: 'DataMatrix',
    text,
    bytesB64: Buffer.from(text, 'latin1').toString('base64'),
    contentKind: 'Text',
    symbologyId: ']d1',
    ...overrides,
  };
}

/** The redeem URL of one e-prescription, as it appears in its Data Matrix code. */
export function anEPrescriptionUrl(n: number): string {
  return `Task/160.000.000.000.00${n}.0${n}/$accept?ac=${String(n).repeat(64)}`;
}

/** An e-prescription Data Matrix code: {"urls": [...]} with one URL per prescription. */
export function anEPrescriptionCode(...urls: string[]): DecodedCode {
  return aDecodedCode({ text: JSON.stringify({ urls }) });
}

export function anEntry(code: DecodedCode, sourceName = 'rezept.pdf'): ScanEntry {
  return { ...code, sources: [{ kind: 'attachment', name: sourceName, partName: '1.2', page: 1 }] };
}

export function codesFrom(attachmentName: string, ...codes: DecodedCode[]): ScanEvent {
  return { type: 'codes', source: { kind: 'attachment', name: attachmentName, partName: '1.2' }, codes };
}

/** An overlay in a fresh DOM document with a recording clipboard. Needs a DOM test environment. */
export function anOverlay(options: { clipboardFails?: boolean; clipboardThrows?: boolean } = {}) {
  const doc = document.implementation.createHTMLDocument('message');
  const clipboard: string[] = [];
  const overlay = mountOverlay({
    document: doc,
    t: englishTranslate,
    copy: text => {
      if (options.clipboardThrows) throw new TypeError('navigator.clipboard is undefined');
      if (options.clipboardFails) return Promise.reject(new Error('denied'));
      clipboard.push(text);
      return Promise.resolve();
    },
  });
  const root = () => overlay.shadowRoot();
  return {
    send: (...events: ScanEvent[]) => events.forEach(overlay.handle),
    clipboard,
    root,
    host: () => doc.querySelector('qr-scanner-overlay'),
    text: () => root()?.textContent ?? '',
    entries: () => [...(root()?.querySelectorAll('.entry') ?? [])],
    /** Location line and value of every visible code row. */
    rows: () => [...(root()?.querySelectorAll('.entry') ?? [])].map(e => [e.querySelector('.location')?.textContent, e.querySelector('.value')?.textContent]),
    click: (selector: string) => (root()?.querySelector(selector) as HTMLElement | null)?.click(),
    /** Opens the panel from the badge it starts minimized to. */
    expand: () => (root()?.querySelector('.badge') as HTMLElement | null)?.click(),
  };
}
