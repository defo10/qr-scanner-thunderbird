// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { E_PRESCRIPTION_URLS } from '../../scripts/lib/pdf-fixtures';
import { aFileAttachment, aMessageWith, anOverlay, aRunningScanService } from '../helpers/builders';
import { pdfFixture } from '../helpers/node-pdf';

const [first, second, third] = E_PRESCRIPTION_URLS;
const token = (...urls: string[]) => JSON.stringify({ urls });

describe('an e-prescription printout with a collective code', () => {
  it('decodes the collective code and all three single codes from the PDF', async () => {
    const { mail } = aRunningScanService();
    const id = mail.deliver(aMessageWith(aFileAttachment('rezept.pdf', 'application/pdf', pdfFixture('eprescription.pdf'))));

    const events = await mail.display(id).events;

    const texts = events.flatMap(e => (e.type === 'codes' ? e.codes.map(c => c.text) : []));
    expect(texts).toHaveLength(4);
    expect(texts).toEqual(expect.arrayContaining([
      token(first, second, third),
      token(first),
      token(second),
      token(third),
    ]));
  });

  it('shows only the collective code, with the three single codes folded under it', async () => {
    const { mail } = aRunningScanService();
    const id = mail.deliver(aMessageWith(aFileAttachment('rezept.pdf', 'application/pdf', pdfFixture('eprescription.pdf'))));
    const overlay = anOverlay();

    overlay.send(...await mail.display(id).events);

    expect(overlay.root()?.querySelector('.badge')?.textContent).toBe('▦ 1');
    overlay.expand();
    expect(overlay.rows()).toEqual([['rezept.pdf · p.1', token(first, second, third)]]);
    expect(overlay.root()?.querySelector('.included-toggle')?.textContent).toBe('▸ 3 included codes');

    overlay.click('.included-toggle');
    expect(overlay.rows().slice(1).map(([, value]) => value)).toEqual(expect.arrayContaining([token(first), token(second), token(third)]));
  });
});
