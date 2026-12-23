import { describe, expect, it } from 'vitest';
import { createPaymentProvider } from './payment-provider.js';

describe('payment provider', () => {
  it('the test token decides, and the same key gives the same reference', async () => {
    const provider = createPaymentProvider({});
    const charge = (paymentToken: string) => provider.charge({ idempotencyKey: 'o1', amountPence: 100, paymentToken });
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
});
