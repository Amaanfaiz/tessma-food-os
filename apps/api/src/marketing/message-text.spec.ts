import { describe, expect, it } from 'vitest';
import { birthdaysAhead, fill, firstName, wordsProblem } from './message-text.js';

const values = { name: '{code}', business: 'Shop', code: 'SAVE10', percent: '10' };

describe('the words of a message', () => {
  it('fills in each word once, and never what a customer typed as their name', () => {
    expect(fill('Hi {name}, {code} at {business}: {percent}%', values)).toBe('Hi {code}, SAVE10 at Shop: 10%');
    expect(firstName('  Ana  María López ')).toBe('Ana');
  });

  it('refuses unknown words, loose brackets, repeats, and a birthday percentage elsewhere', () => {
    expect(wordsProblem('away', 'Hi {name}, use {code}')).toBeNull();
    expect(wordsProblem('birthday', '{percent}% off')).toBeNull();
    for (const bad of ['{percent}% off', '{email}', '{ name }', '{}', 'Hi {name', 'a } b', '{{name}}']) expect(wordsProblem('away', bad), bad).toContain('only use: name, business, code.');
    expect(wordsProblem('welcome', '{name} {name}')).toContain('only once');
  });
});

describe('birthdays ahead', () => {
  it('crosses New Year with the right year', () => {
    expect(birthdaysAhead('2026-12-31', 1)).toEqual([{ day: 31, month: 12, year: 2026 }, { day: 1, month: 1, year: 2027 }]);
  });
  it('29 February is 1 March in other years, and itself in a leap year', () => {
    const feb29 = (today: string) => birthdaysAhead(today, 0).some((d) => d.day === 29 && d.month === 2);
    expect([feb29('2027-03-01'), feb29('2028-02-29'), feb29('2028-03-01')]).toEqual([true, true, false]);
  });
});
