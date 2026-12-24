import { z } from 'zod';
import type { OrderStatus } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { TILL_METHODS, type TillMethod } from '../payments/till-payment.js';
import { shortText } from '../storefront/storefront.schemas.js';
import { tillLines } from '../till/till.schemas.js';

const label = shortText(10).pipe(z.string().min(1, 'Enter a number or a short name.'));
const seats = z.int('Enter the number of seats.').min(1, 'Enter 1 to 100.').max(100, 'Enter 1 to 100.');

export const newTableSchema = z.strictObject({ label, seats });
export type NewTable = z.infer<typeof newTableSchema>;
export const changeTableSchema = z
  .strictObject({ label: label.optional(), seats: seats.optional(), isActive: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field to change.');
export type ChangeTable = z.infer<typeof changeTableSchema>;

/** `billId`: the bill the waiter was looking at; null = the table was free. */
export const roundSchema = z.strictObject({ ...tillLines, billId: uuid.nullable() });
export type Round = z.infer<typeof roundSchema>;

/** `method: null` frees a table where everything was cancelled. */
export const payBillSchema = z.strictObject({ method: z.enum(TILL_METHODS, 'Choose cash or card.').nullable(), expectedTotalPence: z.int().min(0) });
export type PayBill = z.infer<typeof payBillSchema>;

export interface TableDto {
  id: string;
  label: string;
  seats: number;
  isActive: boolean;
}
export interface FloorTable extends TableDto {
  /** null = free. */
  bill: {
    id: string;
    openedAt: string;
    /** What the guests owe so far. */
    totalPence: number;
    /** Rounds waiting to be brought to the table. */
    ready: number;
    /** Rounds the kitchen still has to finish. */
    cooking: number;
  } | null;
}
export interface Floor {
  /** The server's time: a tablet's own clock may be wrong. */
  now: string;
  location: { id: string; name: string };
  tables: FloorTable[];
}
export interface BillRound {
  id: string;
  reference: string;
  status: OrderStatus;
  sentAt: string;
  by: string | null;
  allergies: string | null;
  totalPence: number;
  lines: { id: string; name: string; brandName: string; options: string[]; quantity: number; note: string | null; lineTotalPence: number }[];
}
export interface TableDetail {
  now: string;
  location: { id: string; name: string; timeZone: string };
  table: TableDto;
  bill: {
    id: string;
    openedAt: string;
    /** Cancelled rounds are listed but not counted. */
    totalPence: number;
    vatPence: number;
    /** Oldest first. */
    rounds: BillRound[];
  } | null;
}
export interface PaidBill {
  totalPence: number;
  method: TillMethod | null;
}
