import { createHash } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import type { ConsentSource, OfferChannel } from '../generated/prisma/enums.js';

export interface OfferWording {
  /** Changes when a word changes. The form sends it back, so we know what the customer read. */
  version: string;
  email: string;
  sms: string;
}

/** The words next to the boxes. They name the business, because consent is given to someone. */
export function offerWording(business: string): OfferWording {
  const email = `Yes, ${business} may email me offers and news. I can stop this at any time in my account.`;
  const sms = `Yes, ${business} may text me offers and news. I can stop this at any time in my account.`;
  return { version: createHash('sha256').update(`${email}\n${sms}`).digest('hex').slice(0, 12), email, sms };
}

const FIELD = { email: 'offersEmail', sms: 'offersSms' } as const satisfies Record<OfferChannel, keyof Prisma.CustomerUpdateInput>;

/** Changes one permission and keeps the proof, in the caller's transaction. False if it already was so: then nothing is written. */
export async function setConsent(
  tx: Prisma.TransactionClient,
  { tenantId, customerId }: { tenantId: string; customerId: string },
  consent: { channel: OfferChannel; granted: boolean; wording: string; source: ConsentSource; actorUserId?: string },
): Promise<boolean> {
  const field = FIELD[consent.channel];
  const { count } = await tx.customer.updateMany({ where: { tenantId, id: customerId, [field]: !consent.granted }, data: { [field]: consent.granted } });
  if (count === 0) return false;
  await tx.offerConsent.create({ data: { tenantId, customerId, ...consent } });
  return true;
}
