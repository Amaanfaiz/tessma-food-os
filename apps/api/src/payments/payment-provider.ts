/**
 * The one place that talks to a payment company. Phase 1 has only the simulated provider; a real
 * one (Stripe test mode, once approved) implements the same class. Card details never reach us.
 */
export interface ChargeRequest {
  /** Our order id. A provider must return the same result for a repeated key, never charge twice. */
  idempotencyKey: string;
  amountPence: number;
  /** What the payment form gave the browser. Never card details. */
  paymentToken: string;
}
export type ChargeResult = { status: 'succeeded' | 'failed'; reference: string };

export interface RefundRequest {
  /** Our order id. A provider must refund once for a repeated key. */
  idempotencyKey: string;
  /** The reference of the charge. */
  chargeReference: string;
  amountPence: number;
}

export abstract class PaymentProvider {
  abstract readonly name: string;
  /** Throws if the provider can't be reached: the outcome is then unknown and must be retried. */
  abstract charge(request: ChargeRequest): Promise<ChargeResult>;
  /** Gives the whole amount back. Throws if it didn't, or if that is unknown: ask again with the same key. */
  abstract refund(request: RefundRequest): Promise<{ reference: string }>;
}

export const TEST_TOKENS = ['test_approve', 'test_decline'] as const;

/** No money, no card, no network: the chosen test token decides the outcome. */
export class SimulatedPaymentProvider extends PaymentProvider {
  readonly name = 'simulated';

  charge({ idempotencyKey, paymentToken }: ChargeRequest): Promise<ChargeResult> {
    return Promise.resolve({
      status: paymentToken === 'test_approve' ? 'succeeded' : 'failed',
      reference: `simulated_${idempotencyKey}`,
    });
  }

  refund({ idempotencyKey }: RefundRequest): Promise<{ reference: string }> {
    return Promise.resolve({ reference: `simulated_refund_${idempotencyKey}` });
  }
}

/** Simulated payments in production would give food away, so that has to be asked for explicitly. */
export function createPaymentProvider(env: NodeJS.ProcessEnv): PaymentProvider {
  if (env.NODE_ENV === 'production' && env.ALLOW_SIMULATED_PAYMENTS !== 'true') {
    throw new Error('No payment provider: the simulated one needs ALLOW_SIMULATED_PAYMENTS=true in production.');
  }
  return new SimulatedPaymentProvider();
}
