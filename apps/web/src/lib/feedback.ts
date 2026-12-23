/** Lowest first. The number is always shown with its words, so nobody has to guess which end is good. */
export const RATINGS = [
  { value: 1, label: "Very bad" },
  { value: 2, label: "Bad" },
  { value: 3, label: "OK" },
  { value: 4, label: "Good" },
  { value: 5, label: "Very good" },
] as const;
/** Up to this rating somebody should look at it. The API uses the same number. */
export const LOW_RATING = 3;

export const ratingText = (rating: number) => `${rating} of 5 · ${RATINGS[rating - 1]?.label ?? ""}`;
export const ratingTone = (rating: number) => (rating < LOW_RATING ? "danger" : rating === LOW_RATING ? "warning" : "success");

export type Feedback = {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  order: { id: string; reference: string; locationName: string; timeZone: string; brandNames: string[] };
  handled: { at: string; by: string; note: string } | null;
};
export type FeedbackPage = {
  summary: { count: number; average: number | null; attention: number };
  feedback: Feedback[];
  nextCursor: string | null;
};
