import { describe, expect, it } from 'vitest';
import { aDecodedCode, anEntry, anEPrescriptionCode, anEPrescriptionUrl } from '../../../tests/helpers/builders';
import { groupCodes } from './index';

describe('grouping codes under the aggregate that bundles them', () => {
  it('nests three single prescriptions under the collective code holding all three', () => {
    const first = anEntry(anEPrescriptionCode(anEPrescriptionUrl(1)));
    const second = anEntry(anEPrescriptionCode(anEPrescriptionUrl(2)));
    const third = anEntry(anEPrescriptionCode(anEPrescriptionUrl(3)));
    const collective = anEntry(anEPrescriptionCode(anEPrescriptionUrl(1), anEPrescriptionUrl(2), anEPrescriptionUrl(3)));

    const groups = groupCodes([first, second, third, collective]);

    expect(groups).toEqual([{ entry: collective, included: [first, second, third] }]);
  });

  it('lists aggregates first, then the remaining codes in the order they were found', () => {
    const unrelated = anEntry(aDecodedCode({ text: 'PZN-12345' }));
    const single = anEntry(anEPrescriptionCode(anEPrescriptionUrl(1)));
    const collective = anEntry(anEPrescriptionCode(anEPrescriptionUrl(1), anEPrescriptionUrl(2)));
    const otherSingle = anEntry(anEPrescriptionCode(anEPrescriptionUrl(7)));

    const groups = groupCodes([unrelated, single, collective, otherSingle]);

    expect(groups.map(g => g.entry)).toEqual([collective, unrelated, otherSingle]);
  });

  it('keeps both codes on top when their URLs only partly overlap', () => {
    const left = anEntry(anEPrescriptionCode(anEPrescriptionUrl(1), anEPrescriptionUrl(2)));
    const right = anEntry(anEPrescriptionCode(anEPrescriptionUrl(2), anEPrescriptionUrl(3)));

    const groups = groupCodes([left, right]);

    expect(groups).toEqual([{ entry: left, included: [] }, { entry: right, included: [] }]);
  });

  it('puts a code covered by two bundles under the larger one', () => {
    const single = anEntry(anEPrescriptionCode(anEPrescriptionUrl(1)));
    const pair = anEntry(anEPrescriptionCode(anEPrescriptionUrl(1), anEPrescriptionUrl(2)));
    const triple = anEntry(anEPrescriptionCode(anEPrescriptionUrl(1), anEPrescriptionUrl(2), anEPrescriptionUrl(3)));

    const groups = groupCodes([single, pair, triple]);

    expect(groups).toEqual([{ entry: triple, included: [single, pair] }]);
  });

  it('treats codes that only look like bundles as ordinary codes', () => {
    const notAnArray = anEntry(aDecodedCode({ text: '{"urls": "Task/1"}' }));
    const brokenJson = anEntry(aDecodedCode({ text: '{"urls": ["Task/1"' }));
    const emptyList = anEntry(aDecodedCode({ text: '{"urls": []}' }));
    const bundle = anEntry(anEPrescriptionCode('Task/1', 'Task/2'));

    const groups = groupCodes([notAnArray, brokenJson, emptyList, bundle]);

    expect(groups.every(g => g.included.length === 0)).toBe(true);
    expect(groups.map(g => g.entry)).toEqual([notAnArray, brokenJson, emptyList, bundle]);
  });
});
