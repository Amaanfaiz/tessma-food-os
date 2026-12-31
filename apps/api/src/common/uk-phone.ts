import { z } from 'zod';

/** Kept without spaces. */
export const ukPhone = z
  .string()
  .transform((p) => p.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^(?:\+44|0)\d{9,10}$/, 'Enter a UK phone number, like 07700 900123.'));
