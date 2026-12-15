import { z } from 'zod';
import { uuid } from '../organisation/organisation.schemas.js';

const name = z.string().trim().min(1, 'Enter a name.').max(40, 'Use 40 characters or fewer.');

export const createStationSchema = z.strictObject({ name });
export const updateStationSchema = z
  .strictObject({ name: name.optional(), isActive: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field to change.');
/** The full set: a category left out has no station. */
export const setRoutesSchema = z.strictObject({
  routes: z
    .array(z.strictObject({ categoryId: uuid, stationId: uuid }))
    .max(500)
    .refine((routes) => new Set(routes.map((r) => r.categoryId)).size === routes.length, 'List each category once.'),
});

export type CreateStation = z.infer<typeof createStationSchema>;
export type UpdateStation = z.infer<typeof updateStationSchema>;
export type SetRoutes = z.infer<typeof setRoutesSchema>;

export interface StationDto {
  id: string;
  name: string;
  isActive: boolean;
}
export interface StationSetup {
  stations: StationDto[];
  /** Every menu category of the brands trading here; `stationId` null = nobody cooks it yet. */
  categories: { id: string; name: string; brandName: string; stationId: string | null }[];
}
