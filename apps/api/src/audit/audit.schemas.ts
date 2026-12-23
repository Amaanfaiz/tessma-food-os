import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { uuid } from '../organisation/organisation.schemas.js';

/** changes = everything but the kitchen's taps and sign-ins, which would bury the rest. */
export const AREAS = ['changes', 'menu', 'locations', 'team', 'discounts', 'customers', 'orders', 'sign_ins', 'all'] as const;
export type Area = (typeof AREAS)[number];

export const listAuditSchema = z.strictObject({
  area: z.enum(AREAS).default('changes'),
  /** Only what this member of staff did. */
  actorId: uuid.optional(),
  /** The `nextCursor` of the previous page. */
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ListAudit = z.infer<typeof listAuditSchema>;

export interface AuditView {
  id: string;
  at: string;
  by: string;
  /** e.g. "product.updated" */
  action: string;
  /** What the record is called now; null if it has no name. */
  subject: string | null;
  /** The values that were saved. */
  changes: Prisma.JsonValue;
}
export interface AuditPage {
  events: AuditView[];
  nextCursor: string | null;
}
