import { describe, expect, it } from 'vitest';
import { createPaymentProvider } from './payment-provider.js';

describe('payment provider', () => {
  it('the test token decides, and the same key gives the same reference', async () => {
    const provider = createPaymentProvider({});
    const charge = (paymentToken: string) => provider.charge({ idempotencyKey: 'o1', amountPence: 100, paymentToken, chargeReference: null });
    expect(await charge('test_approve')).toEqual({ status: 'succeeded', reference: 'simulated_o1' });
    expect(await charge('test_approve')).toEqual(await charge('test_approve'));
    expect((await charge('test_decline')).status).toBe('failed');
    expect((await charge('anything else')).status).toBe('failed');
  });

  it('refunds the same way for the same key', async () => {
    const refund = () => createPaymentProvider({}).refund({ idempotencyKey: 'o1', chargeReference: 'simulated_o1', amountPence: 100 });
    expect(await refund()).toEqual({ reference: 'simulated_refund_o1' });
    expect(await refund()).toEqual(await refund());
  });

  it('refuses simulated payments in production unless asked for', () => {
    expect(() => createPaymentProvider({ NODE_ENV: 'production' })).toThrow(/ALLOW_SIMULATED_PAYMENTS/);
    expect(createPaymentProvider({ NODE_ENV: 'production', ALLOW_SIMULATED_PAYMENTS: 'true' }).name).toBe('simulated');
  });

  it('uses Stripe when both test keys are set, and never a real key', () => {
    const STRIPE_SECRET_KEY = 'sk_test_made_up';
    const STRIPE_PUBLISHABLE_KEY = 'pk_test_made_up';
    expect(createPaymentProvider({ STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY }).name).toBe('stripe');
    expect(createPaymentProvider({ STRIPE_SECRET_KEY: '', STRIPE_PUBLISHABLE_KEY: '' }).name).toBe('simulated');
    expect(() => createPaymentProvider({ STRIPE_SECRET_KEY })).toThrow(/STRIPE_PUBLISHABLE_KEY must be a test key/);
    expect(() => createPaymentProvider({ STRIPE_PUBLISHABLE_KEY })).toThrow(/STRIPE_SECRET_KEY must be a test key/);
    expect(() => createPaymentProvider({ STRIPE_SECRET_KEY: 'sk_live_made_up', STRIPE_PUBLISHABLE_KEY })).toThrow(/^STRIPE_SECRET_KEY must be a test key: it starts with sk_test_ or rk_test_\.$/);
    expect(() => createPaymentProvider({ STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY: 'pk_live_made_up' })).toThrow(/test key/);
    expect(() => createPaymentProvider({ STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY, NODE_ENV: 'production' })).toThrow(/ALLOW_SIMULATED_PAYMENTS/);
  });
});
