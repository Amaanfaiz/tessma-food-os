import { describe, expect, it } from 'vitest';
import { AREA_CODE, codesFor, FULL_POSTCODE, tidyCode, tidyPostcode } from './delivery-postcode.js';

describe('postcodes', () => {
  it('tidies what people type', () => {
    expect(['wa141ab', ' WA14 1AB ', 'wa14  1ab', 'm11aa'].map(tidyPostcode)).toEqual(['WA14 1AB', 'WA14 1AB', 'WA14 1AB', 'M1 1AA']);
    expect(tidyCode(' wa14   1 ')).toBe('WA14 1');
  });

  it('a short district is never confused with a longer one', () => {
    expect(codesFor('M1 1AA')).toEqual(['M1 1', 'M1']);
    expect(codesFor('M11 1AA')).toEqual(['M11 1', 'M11']);
    expect(codesFor('EC1A 1BB')).toEqual(['EC1A 1', 'EC1A']);
  });

  it.each(['WA14', 'WA14 1', 'M1', 'EC1A', 'EC1A 1'])('accepts %s as an area', (code) => expect(AREA_CODE.test(code)).toBe(true));
  it.each(['', 'WA', 'WA141', 'WA14 1AB', '14', 'WA14 12', 'ALTRINCHAM', 'WA14\n'])('refuses %j as an area', (code) => expect(AREA_CODE.test(code)).toBe(false));
  it.each(['WA14', '1AB', 'WA14 1A', 'WA14 1ABC', '<b>'])('refuses %s as a whole postcode', (code) => expect(FULL_POSTCODE.test(code)).toBe(false));
});
