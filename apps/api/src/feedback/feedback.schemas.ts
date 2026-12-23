import { z } from 'zod';
import { uuid } from '../organisation/organisation.schemas.js';

/** Up to this rating somebody should look at it. */
export const LOW_RATING = 3;

const text = z.string().trim().max(1000, 'Use 1000 characters or fewer.').default('');

export const sendFeedbackSchema = z.strictObject({
  rating: z.int('Choose a rating.').min(1, 'Choose a rating.').max(5, 'Choose a rating.'),
  comment: text,
});
export type NewFeedback = z.infer<typeof sendFeedbackSchema>;

export const listFeedbackSchema = z.strictObject({
  /** attention = low ratings nobody has dealt with yet. */
  view: z.enum(['attention', 'all']).default('attention'),
  /** The `nextCursor` of the previous page. */
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListFeedback = z.infer<typeof listFeedbackSchema>;

export const handleFeedbackSchema = z.strictObject({ note: text });
export type HandleFeedback = z.infer<typeof handleFeedbackSchema>;

export interface FeedbackView {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  order: { id: string; reference: string; locationName: string; timeZone: string; brandNames: string[] };
  handled: { at: string; by: string; note: string } | null;
}
export interface FeedbackPage {
  /** Of all feedback ever received; `average` is null without any. */
  summary: { count: number; average: number | null; attention: number };
  feedback: FeedbackView[];
  nextCursor: string | null;
}
