import Stripe from 'stripe';
import { orderReference } from '../common/order-reference.js';
import type { CaptureRequest, ChargeRequest, ChargeResult, OpenRequest, PaymentProvider, RefundRequest } from './payment-provider.js';

/** What the browser gets from Stripe in exchange for the card. */
export const STRIPE_TOKEN = /^ctoken_[A-Za-z0-9]{1,100}$/;

/** Stripe, by card, Apple Pay or Google Pay (ADR 0040). The money is held first; `capture` takes it. */
export class StripePaymentProvider implements PaymentProvider {
  readonly name = 'stripe';
  private readonly stripe: Stripe;

  /** `connection`: somewhere else than Stripe, for tests. */
  constructor(
    secretKey: string,
    private readonly webhookSecret: string | null,
    connection: { host?: string; port?: number; protocol?: 'http' } = {},
  ) {
    this.stripe = new Stripe(secretKey, { timeout: 8000, maxNetworkRetries: 1, telemetry: false, ...connection });
  }

  /** Stripe learns our order number and the amount: no name, phone or dishes. */
  async open({ orderId, amountPence }: OpenRequest): Promise<string> {
    const { id } = await this.stripe.paymentIntents.create(
      {
        amount: amountPence,
        currency: 'gbp',
        capture_method: 'manual',
        allowed_payment_method_types: ['card'], // Apple Pay and Google Pay are cards too
        description: `Order ${orderReference(orderId)}`,
        metadata: { orderId },
      },
      { idempotencyKey: `open-${orderId}` },
    );
    return id;
  }

  async charge({ paymentToken, chargeReference }: ChargeRequest): Promise<ChargeResult> {
    if (!chargeReference) throw new Error('This payment was never opened.');
    // Asked again: after the bank's check, or because the first answer got lost.
    const before = await this.check(chargeReference);
    if (before.status !== 'open') return before;
    if (!STRIPE_TOKEN.test(paymentToken)) return this.abandon(chargeReference);
    try {
      const intent = await this.stripe.paymentIntents.confirm(
        chargeReference,
        { confirmation_token: paymentToken, use_stripe_sdk: true },
        { idempotencyKey: `pay-${chargeReference}-${paymentToken}` },
      );
      return await this.result(intent);
    } catch (error) {
      if (error instanceof Stripe.errors.StripeCardError) return this.abandon(chargeReference);
      // The same payment twice at once: the other request got there first.
      const now = await this.check(chargeReference);
      if (now.status !== 'open') return now;
      throw error;
    }
  }

  async check(chargeReference: string): Promise<ChargeResult> {
    return this.result(await this.stripe.paymentIntents.retrieve(chargeReference));
  }

  async abandon(chargeReference: string): Promise<ChargeResult> {
    try {
      await this.stripe.paymentIntents.cancel(chargeReference);
      return { status: 'failed', reference: chargeReference };
    } catch (error) {
      const intent = await this.stripe.paymentIntents.retrieve(chargeReference);
      if (['canceled', 'requires_capture', 'succeeded'].includes(intent.status)) return this.result(intent);
      throw error;
    }
  }

  async capture({ idempotencyKey, chargeReference }: CaptureRequest): Promise<'succeeded' | 'failed'> {
    try {
      await this.stripe.paymentIntents.capture(chargeReference, {}, { idempotencyKey: `capture-${idempotencyKey}` });
      return 'succeeded';
    } catch (error) {
      const { status } = await this.stripe.paymentIntents.retrieve(chargeReference);
      if (status === 'succeeded') return 'succeeded';
      if (status === 'canceled') return 'failed'; // the bank lets go of the money after about a week
      throw error;
    }
  }

  /** Money that was only held is let go of; money that was taken is sent back. */
  async refund({ idempotencyKey, chargeReference, amountPence }: RefundRequest): Promise<{ reference: string }> {
    const { status } = await this.stripe.paymentIntents.retrieve(chargeReference);
    if (status === 'canceled') return { reference: chargeReference };
    if (status === 'requires_capture') {
      await this.stripe.paymentIntents.cancel(chargeReference);
      return { reference: chargeReference };
    }
    const refund = await this.stripe.refunds.create({ payment_intent: chargeReference, amount: amountPence }, { idempotencyKey: `refund-${idempotencyKey}` });
    if (refund.status === 'failed' || refund.status === 'canceled') throw new Error(`Stripe couldn’t refund: ${refund.status}`);
    return { reference: refund.id };
  }

  readEvent(body: Buffer, signature: string): string | null {
    if (!this.webhookSecret) throw new Error('STRIPE_WEBHOOK_SECRET is not set.');
    const event = this.stripe.webhooks.constructEvent(body, signature, this.webhookSecret);
    return event.type.startsWith('payment_intent.') ? (event.data.object as Stripe.PaymentIntent).id : null;
  }

  private async result({ id: reference, status, client_secret: clientSecret, last_payment_error: refused }: Stripe.PaymentIntent): Promise<ChargeResult> {
    if (status === 'requires_capture') return { status: 'authorized', reference };
    if (status === 'succeeded') return { status: 'succeeded', reference };
    if (status === 'canceled') return { status: 'failed', reference };
    if (status === 'requires_action' && clientSecret) return { status: 'action_required', reference, clientSecret };
    // One order, one try: a payment that was refused can't be finished later, when nobody is waiting for it.
    if (status === 'requires_payment_method' && refused) return this.abandon(reference);
    return { status: 'open', reference };
  }
}
