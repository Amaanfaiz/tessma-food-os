import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import Stripe from 'stripe';
import type { App } from 'supertest/types.js';
import { vi, type MockInstance } from 'vitest';
import { Clock } from '../src/common/clock.js';
import { OrderPaymentsService } from '../src/payments/order-payments.service.js';
import { StripePaymentProvider } from '../src/payments/stripe-provider.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { FakeStripe } from './fake-stripe.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

const SLOT = '2026-12-15T13:00:00.000Z';
const NOW = new Date('2026-12-15T12:00:00Z'); // a Tuesday, noon in London
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const WEBHOOK_SECRET = 'whsec_made_up_for_this_test';

describe('Stripe payments, against a stand-in for Stripe (e2e)', () => {
  const stripe = new FakeStripe();
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let shop: Awaited<ReturnType<typeof createTenant>>;
  let kitchen: string;
  let otherAdmin: string;
  let other: Awaited<ReturnType<typeof createTenant>>;
  let productId: string;
  let now: MockInstance<Clock['now']>;

  const body = (paymentToken = `ctoken_ok${randomUUID().slice(0, 8)}`) => ({
    idempotencyKey: randomUUID(),
    customer: { name: 'Test Customer', phone: '07700 900123' },
    collectionAt: SLOT,
    lines: [{ productId, optionIds: [], quantity: 1 }],
    expectedTotalPence: 1000,
    paymentToken,
  });
  const post = (path: string, token: string | null, data: object = {}) => {
    const req = request(app.getHttpServer()).post(path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return req.send(data);
  };
  const checkout = (order: object) => post(`/v1/storefront/${shop.tenant.slug}/locations/main/orders`, null, order);
  const place = async () => (await checkout(body()).expect(200)).body.data.id as string;
  const stored = async (where: { id?: string; idempotencyKey?: string }) => {
    const { payment, ...order } = await prisma.order.findFirstOrThrow({ where, include: { payment: true } });
    return { ...order, payment: payment!, atStripe: stripe.intents.get(payment?.providerReference ?? '')?.status };
  };
  /** The payment is dated by the database, so move it instead of the clock. */
  const age = (orderId: string, minutes: number) => prisma.payment.updateMany({ where: { orderId }, data: { createdAt: later(-minutes) } });
  const followUp = () => app.get(OrderPaymentsService).followUp();
  const attention = async () => {
    const res = await request(app.getHttpServer()).get('/v1/attention').set('Authorization', `Bearer ${kitchen}`).expect(200);
    return (res.body.data as { kind: string; items: { id: string }[] }[]).flatMap((g) => g.items.map((i) => [g.kind, i.id]));
  };

  beforeAll(async () => {
    const connection = await stripe.start();
    ({ app, prisma } = await createTestApp(new StripePaymentProvider('sk_test_made_up', WEBHOOK_SECRET, connection)));
    now = vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    shop = await createTenant(prisma, 'stripe', ['Card Kitchen']);
    other = await createTenant(prisma, 'stripe-other', ['Other']);
    const tenantId = shop.tenant.id;
    kitchen = await signIn(app, await createStaff(prisma, tenantId, 'kitchen'));
    otherAdmin = await signIn(app, await createStaff(prisma, other.tenant.id, 'admin'));
    const { id: taxRateId } = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const { id: categoryId } = await prisma.category.create({ data: { tenantId, brandId: shop.brands[0].id, name: 'Mains' } });
    ({ id: productId } = await prisma.product.create({ data: { tenantId, brandId: shop.brands[0].id, categoryId, taxRateId, name: 'Rice', pricePence: 1000 } }));
    await prisma.location.update({ where: { id: shop.location.id }, data: { collectionLeadMinutes: 20, collectionSlotMinutes: 30, collectionDaysAhead: 1 } });
    await prisma.openingHours.create({ data: { tenantId, locationId: shop.location.id, weekday: 2, opensMinute: 660, closesMinute: 840 } });
  });
  beforeEach(() => {
    now.mockReturnValue(NOW);
    stripe.broken = stripe.loseAnswerOf = null;
  });
  afterAll(async () => {
    await deleteTenant(prisma, shop.tenant.id);
    await deleteTenant(prisma, other.tenant.id);
    await app.close();
    await stripe.stop();
  });

  it('the money is held when the order is placed, and taken once the kitchen accepts', async () => {
    const id = await place();
    expect(await stored({ id })).toMatchObject({ status: 'placed', payment: { provider: 'stripe', status: 'authorized' }, atStripe: 'requires_capture' });
    await followUp();
    expect((await stored({ id })).atStripe).toBe('requires_capture'); // nobody accepted it yet

    await post(`/v1/orders/${id}/accept`, otherAdmin).expect(404); // another business can't take it
    expect((await stored({ id })).atStripe).toBe('requires_capture');
    await post(`/v1/orders/${id}/accept`, kitchen).expect(200);
    await vi.waitFor(async () => expect(await stored({ id })).toMatchObject({ payment: { status: 'succeeded' }, atStripe: 'succeeded' }));
  });

  it('a kitchen that accepts by itself takes the money at once', async () => {
    await prisma.location.update({ where: { id: shop.location.id }, data: { autoAccept: true } });
    const id = await place();
    await prisma.location.update({ where: { id: shop.location.id }, data: { autoAccept: false } });
    await vi.waitFor(async () => expect(await stored({ id })).toMatchObject({ status: 'accepted', payment: { status: 'succeeded' } }));
  });

  it('if Stripe is away when the kitchen accepts, the order goes on and the money is taken later', async () => {
    const id = await place();
    stripe.broken = '/capture';
    await post(`/v1/orders/${id}/accept`, kitchen).expect(200);
    await followUp();
    expect(await stored({ id })).toMatchObject({ status: 'accepted', payment: { status: 'authorized' } });
    stripe.broken = null;
    await followUp();
    expect(await stored({ id })).toMatchObject({ payment: { status: 'succeeded' }, atStripe: 'succeeded' });
  });

  it('takes the money of an order far ahead before the bank lets go of it', async () => {
    const id = await place();
    await age(id, 5.9 * 24 * 60);
    await followUp();
    expect((await stored({ id })).payment.status).toBe('authorized');
    await age(id, 6.1 * 24 * 60);
    await followUp();
    expect(await stored({ id })).toMatchObject({ status: 'placed', payment: { status: 'succeeded' } });
  });

  it('tells the kitchen when the held money is gone', async () => {
    const id = await place();
    stripe.intents.get((await stored({ id })).payment.providerReference!)!.status = 'canceled';
    await post(`/v1/orders/${id}/accept`, kitchen).expect(200);
    await vi.waitFor(async () => expect(await stored({ id })).toMatchObject({ status: 'accepted', payment: { status: 'failed' } }));
    expect(await attention()).toContainEqual(['payment_lost', id]);
  });

  it('cancelling lets go of held money, and sends taken money back', async () => {
    const refunds = stripe.refunds.length;
    const held = await place();
    const res = await post(`/v1/orders/${held}/cancel`, kitchen, { reason: 'sold_out' }).expect(200);
    expect(res.body.data).toMatchObject({ paymentSimulated: false, cancellation: { refunded: true, heldOnly: true } });
    expect((await stored({ id: held })).atStripe).toBe('canceled');
    expect(stripe.refunds).toHaveLength(refunds); // it never left the customer

    const taken = await place();
    await post(`/v1/orders/${taken}/accept`, kitchen).expect(200);
    await vi.waitFor(async () => expect((await stored({ id: taken })).payment.status).toBe('succeeded'));
    await post(`/v1/orders/${taken}/cancel`, kitchen, { reason: 'sold_out' }).expect(200);
    const { payment } = await stored({ id: taken });
    expect(payment.refundedAt).not.toBeNull();
    const page = await request(app.getHttpServer()).get(`/v1/storefront/${shop.tenant.slug}/orders/${taken}`).expect(200);
    expect(page.body.data.cancellation).toEqual({ reason: 'sold_out', refunded: true, heldOnly: false });
    expect(stripe.refunds.slice(refunds)).toEqual([{ payment_intent: payment.providerReference, amount: '1000' }]);
  });

  it('held money that couldn’t be let go of is still owed: staff see it and try again', async () => {
    const id = await place();
    stripe.broken = '/cancel';
    await post(`/v1/orders/${id}/cancel`, kitchen, { reason: 'sold_out' }).expect(200);
    expect(await attention()).toContainEqual(['refund', id]);
    stripe.broken = null;
    await post(`/v1/orders/${id}/cancel`, kitchen, { reason: 'sold_out' }).expect(200);
    expect(await attention()).not.toContainEqual(['refund', id]);
  });

  it('a declined card places no order, and nobody can finish that payment later', async () => {
    const order = body('ctoken_decline');
    expect((await checkout(order).expect(402)).body.error.code).toBe('payment_failed');
    expect(await stored({ idempotencyKey: order.idempotencyKey })).toMatchObject({ status: 'cancelled', payment: { status: 'failed' }, atStripe: 'canceled' });
    await checkout({ ...order, paymentToken: 'ctoken_ok' }).expect(402); // one key, one outcome
    await checkout(body()).expect(200);
  });

  it('a simulated token never pays when Stripe is connected', async () => {
    await checkout(body('test_approve')).expect(402);
    await checkout(body('something_else')).expect(400);
  });

  describe('the bank asks the customer first', () => {
    const ask = async () => {
      const order = body('ctoken_bank');
      const { data } = (await checkout(order).expect(200)).body;
      const { payment } = await stored({ id: data.id });
      expect(data).toMatchObject({ status: 'pending_payment', bankCheck: { clientSecret: `${payment.providerReference}_secret_x` } });
      return { order, id: data.id as string, reference: payment.providerReference! };
    };

    it('approved: the same checkout sent again places the order', async () => {
      const { order, id, reference } = await ask();
      const page = await request(app.getHttpServer()).get(`/v1/storefront/${shop.tenant.slug}/orders/${id}`).expect(200);
      expect(JSON.stringify(page.body)).not.toMatch(/secret|pi_/); // the link may be shared
      stripe.answer(reference, true);
      const { data } = (await checkout(order).expect(200)).body;
      expect(data).toMatchObject({ id, status: 'placed' });
      expect(data).not.toHaveProperty('bankCheck');
    });

    it('refused: nothing is ordered', async () => {
      const { order, id, reference } = await ask();
      stripe.answer(reference, false);
      await checkout(order).expect(402);
      expect(await stored({ id })).toMatchObject({ status: 'cancelled', atStripe: 'canceled' });
    });

    it('approved, but the page was closed: the order is still placed, once', async () => {
      const { id, reference } = await ask();
      stripe.answer(reference, true);
      await age(id, 1);
      await Promise.all([followUp(), followUp()]);
      expect((await stored({ id })).status).toBe('placed');
      expect(await prisma.orderStatusEvent.count({ where: { orderId: id, toStatus: 'placed' } })).toBe(1);
    });

    it('never answered: it can’t be answered any more once the place is given away', async () => {
      const { id } = await ask();
      await age(id, 14);
      await followUp();
      expect(await stored({ id })).toMatchObject({ status: 'pending_payment', atStripe: 'requires_action' });
      await age(id, 16);
      await followUp();
      expect(await stored({ id })).toMatchObject({ status: 'cancelled', atStripe: 'canceled' });
    });

    it('found much too late: the money goes back, because the place may be gone', async () => {
      const { id, reference } = await ask();
      stripe.answer(reference, true);
      await age(id, 60);
      await followUp();
      expect(await stored({ id })).toMatchObject({ status: 'cancelled', payment: { status: 'failed' }, atStripe: 'canceled' });
    });
  });

  it('a lost answer, also with a new token after a reload: one order and one payment', async () => {
    for (const lost of ['/payment_intents', '/confirm']) {
      const order = body();
      stripe.loseAnswerOf = lost;
      const first = await checkout(order);
      const { data } = (await checkout({ ...order, paymentToken: `ctoken_ok${randomUUID().slice(0, 8)}` }).expect(200)).body;
      expect([200, 502]).toContain(first.status);
      expect(data.status).toBe('placed');
      expect([...stripe.intents.values()].filter((i) => i['metadata[orderId]'] === data.id)).toHaveLength(1);
    }
  });

  it('ordering something else while the first try is unclear ends that try first', async () => {
    const unclear = body('ctoken_bank');
    const { id } = (await checkout(unclear).expect(200)).body.data;
    const changed = { ...unclear, customer: { name: 'Someone Else', phone: '07700 900124' } };
    stripe.broken = '/cancel';
    await checkout(changed).expect(502);
    stripe.broken = null;
    expect((await checkout(changed).expect(409)).body.error.code).toBe('conflict');
    expect(await stored({ id })).toMatchObject({ status: 'cancelled', atStripe: 'canceled' });

    // The money was held after all: they already have an order.
    const paid = body('ctoken_bank');
    const first = (await checkout(paid).expect(200)).body.data.id;
    stripe.intents.get((await stored({ id: first })).payment.providerReference!)!.status = 'succeeded';
    const res = await checkout({ ...paid, customer: { name: 'Someone Else', phone: '07700 900124' } }).expect(409);
    expect(res.body.error).toMatchObject({ code: 'already_ordered', details: [{ path: 'orderId', message: first }] });
  });

  it('the same checkout five times at once: one order and one payment', async () => {
    const order = body();
    const answers = await Promise.all(Array.from({ length: 5 }, () => checkout(order)));
    expect(answers.map((r) => r.status)).toEqual(Array(5).fill(200));
    expect(new Set(answers.map((r) => r.body.data.id)).size).toBe(1);
    expect([...stripe.intents.values()].filter((i) => i['metadata[orderId]'] === answers[0].body.data.id)).toHaveLength(1);
  });

  it('Stripe learns the order number and the amount, nothing about the customer', () => {
    const everything = stripe.sent.join('\n');
    expect(everything).toContain('amount=1000&currency=gbp&capture_method=manual');
    expect(everything).not.toMatch(/Test Customer|07700|Rice/);
  });

  describe('messages from Stripe', () => {
    const send = (event: object, secret = WEBHOOK_SECRET) => {
      const payload = JSON.stringify(event);
      const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
      return request(app.getHttpServer()).post('/v1/payments/stripe/events').set('Content-Type', 'application/json').set('stripe-signature', header).send(payload);
    };
    const about = (id: string) => ({ id: 'evt_1', object: 'event', type: 'payment_intent.amount_capturable_updated', data: { object: { id, object: 'payment_intent', status: 'requires_capture' } } });

    it('place the order as soon as the customer has paid, however often they come', async () => {
      const { data } = (await checkout(body('ctoken_bank')).expect(200)).body;
      const reference = (await stored({ id: data.id })).payment.providerReference!;
      // The message says paid, but Stripe itself says not yet: we believe Stripe.
      await send(about(reference)).expect(200);
      expect((await stored({ id: data.id })).status).toBe('pending_payment');
      stripe.answer(reference, true);
      await send(about(reference)).expect(200);
      await send(about(reference)).expect(200);
      expect((await stored({ id: data.id })).status).toBe('placed');
      expect(await prisma.orderStatusEvent.count({ where: { orderId: data.id, toStatus: 'placed' } })).toBe(1);
    });

    it('are refused without the right signature; others are ignored', async () => {
      await send(about('pi_x'), 'whsec_someone_else').expect(404);
      await post('/v1/payments/stripe/events', null, about('pi_x')).expect(404);
      await send(about('pi_unknown')).expect(200);
      await send({ id: 'evt_2', object: 'event', type: 'customer.created', data: { object: { id: 'cus_1' } } }).expect(200);
    });
  });
});
