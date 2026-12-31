import { StripePaymentProvider } from './stripe-provider.js';

/**
 * The one place that talks to a payment company: Stripe in test mode when its keys are set (ADR 0040), otherwise the
 * simulated one. Card details never reach us.
 */
export interface OpenRequest {
  orderId: string;
  amountPence: number;
}
export interface ChargeRequest {
  /** Our order id. A provider must return the same result for a repeated key, never charge twice. */
  idempotencyKey: string;
  amountPence: number;
  /** What the payment form gave the browser. Never card details. */
  paymentToken: string;
  /** What `open` gave. */
  chargeReference: string | null;
}
/**
 * succeeded = the money is taken; authorized = it is held, and `capture` takes it; action_required = the customer's bank wants
 * them to approve it first; open = nobody has paid yet.
 */
export type ChargeResult =
  | { status: 'succeeded' | 'authorized' | 'failed' | 'open'; reference: string }
  | { status: 'action_required'; reference: string; clientSecret: string };

export interface CaptureRequest {
  idempotencyKey: string;
  chargeReference: string;
  amountPence: number;
}
export type RefundRequest = CaptureRequest;

export abstract class PaymentProvider {
  /** Kept with each payment. */
  abstract readonly name: string;
  /** Announces a payment, before any money moves, so it can always be found again. null = not needed. The same order gives the same one. */
  abstract open(request: OpenRequest): Promise<string | null>;
  /** Throws if the provider can't be reached: the outcome is then unknown and must be retried. */
  abstract charge(request: ChargeRequest): Promise<ChargeResult>;
  /** How a payment stands now. */
  abstract check(chargeReference: string): Promise<ChargeResult>;
  /** Makes sure that an unfinished payment can't be finished any more. Says so if it was too late for that. */
  abstract abandon(chargeReference: string): Promise<ChargeResult>;
  /** Takes the money that was held. failed = it isn't held any more. Throws if that is unknown. */
  abstract capture(request: CaptureRequest): Promise<'succeeded' | 'failed'>;
  /** Gives the whole amount back, or lets go of it. Throws if it didn't, or if that is unknown: ask again with the same key. */
  abstract refund(request: RefundRequest): Promise<{ reference: string }>;
  /** Which payment a message from the payment company is about; null = none of ours. Throws if the message isn't really from them. */
  abstract readEvent(body: Buffer, signature: string): string | null;
}

export const SIMULATED = 'simulated';
export const TEST_TOKENS = ['test_approve', 'test_decline'] as const;

/** No money, no card, no network: the chosen test token decides the outcome. */
export class SimulatedPaymentProvider extends PaymentProvider {
  readonly name = SIMULATED;

  open(): Promise<null> {
    return Promise.resolve(null);
  }

  charge({ idempotencyKey, paymentToken }: Pick<ChargeRequest, 'idempotencyKey' | 'paymentToken'>): Promise<ChargeResult> {
    return Promise.resolve({
      status: paymentToken === 'test_approve' ? 'succeeded' : 'failed',
      reference: `simulated_${idempotencyKey}`,
    });
  }

  refund({ idempotencyKey }: Pick<RefundRequest, 'idempotencyKey'>): Promise<{ reference: string }> {
    return Promise.resolve({ reference: `simulated_refund_${idempotencyKey}` });
  }

  // Its payments are finished at once, so there is nothing to follow up.
  check(reference: string): Promise<ChargeResult> {
    return Promise.resolve({ status: 'failed', reference });
  }
  abandon(reference: string): Promise<ChargeResult> {
    return this.check(reference);
  }
  capture(): Promise<'succeeded'> {
    return Promise.resolve('succeeded');
  }
  readEvent(): never {
    throw new Error('Simulated payments send no messages.');
  }
}

/** Test payments in production would give food away, so that has to be asked for explicitly. Real money isn't possible yet. */
export function createPaymentProvider(env: NodeJS.ProcessEnv): PaymentProvider {
  if (env.NODE_ENV === 'production' && env.ALLOW_SIMULATED_PAYMENTS !== 'true') {
    throw new Error('No real payments yet: test payments need ALLOW_SIMULATED_PAYMENTS=true in production.');
  }
  const { STRIPE_SECRET_KEY: secret, STRIPE_PUBLISHABLE_KEY: publishable, STRIPE_WEBHOOK_SECRET: webhookSecret } = env;
  if (!secret && !publishable) return new SimulatedPaymentProvider();
  // Never the value itself: this ends up in a log.
  if (!secret || !/^(sk|rk)_test_/.test(secret)) throw new Error('STRIPE_SECRET_KEY must be a test key: it starts with sk_test_ or rk_test_.');
  if (!publishable?.startsWith('pk_test_')) throw new Error('STRIPE_PUBLISHABLE_KEY must be a test key: it starts with pk_test_.');
  return new StripePaymentProvider(secret, webhookSecret || null);
}
