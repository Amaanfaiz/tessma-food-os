import { Injectable, Logger } from '@nestjs/common';
import { PENDING_HOLD_MINUTES } from '../collection/collection.service.js';
import { Clock } from '../common/clock.js';
import { autoAccept } from '../orders/order-status.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PaymentProvider, SIMULATED, SimulatedPaymentProvider, type ChargeResult, type RefundRequest } from './payment-provider.js';

const MINUTE = 60_000;
/** A bank holds money for about 7 days. An order for later than that is paid for before the kitchen has accepted it. */
const HOLD_DAYS = 6;
/** The checkout itself is still busy with anything newer. */
const LEAVE_ALONE_SECONDS = 30;
const AT_ONCE = 100;

/**
 * What a payment means for its order (ADR 0040): paid or held = placed, refused = cancelled, accepted = the held money is taken.
 * Every step can be repeated, so the checkout, the payment company's messages and the timer can all do the same work.
 */
@Injectable()
export class OrderPaymentsService {
  private readonly logger = new Logger(OrderPaymentsService.name);
  private readonly simulated = new SimulatedPaymentProvider();

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly payments: PaymentProvider,
  ) {}

  /** Only the first one to get here changes anything. */
  async record(tenantId: string, orderId: string, { status, reference }: { status: 'succeeded' | 'authorized' | 'failed'; reference: string }, note?: string): Promise<void> {
    const paid = status !== 'failed';
    const toStatus = paid ? 'placed' : 'cancelled';
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({ where: { tenantId, id: orderId, status: 'pending_payment' }, data: { status: toStatus } });
      if (count === 0) return;
      await tx.payment.update({ where: { tenantId_orderId: { tenantId, orderId } }, data: { status, providerReference: reference } });
      await tx.orderStatusEvent.create({
        data: { tenantId, orderId, fromStatus: 'pending_payment', toStatus, note: note ?? (paid ? 'Payment succeeded' : 'Payment failed') },
      });
      if (paid) await autoAccept(tx, tenantId, orderId);
    });
    this.captureSoon(tenantId, orderId);
  }

  /** After an order was accepted. The kitchen doesn't wait for the payment company; the timer tries again if this fails. */
  captureSoon(tenantId: string, orderId: string): void {
    void this.capture(tenantId, orderId).catch((error: unknown) => this.logger.error(`Taking the money failed for order ${orderId}`, error));
  }

  /** Gives money back through the company that has it, also after a switch between simulated and Stripe. */
  refund(provider: string, request: RefundRequest): Promise<{ reference: string }> {
    if (provider === this.payments.name) return this.payments.refund(request);
    if (provider === SIMULATED) return this.simulated.refund(request);
    throw new Error(`${provider} is not connected.`);
  }

  /**
   * Ends a try that nobody knows the outcome of, before the customer starts another one: either it did go through, or it never
   * can any more. Throws if the payment company can't be reached.
   */
  async close(tenantId: string, orderId: string): Promise<void> {
    const payment = await this.prisma.payment.findFirst({ where: { tenantId, orderId, provider: this.payments.name, status: 'pending' }, select: { providerReference: true } });
    if (!payment?.providerReference) return; // never got as far as money
    const { status, reference } = await this.payments.abandon(payment.providerReference);
    if (status !== 'open' && status !== 'action_required') await this.record(tenantId, orderId, { status, reference });
  }

  /** The payment company says that something changed. We ask how it stands, and never trust the message for that. */
  async changed(chargeReference: string): Promise<void> {
    const payment = await this.prisma.payment.findFirst({ where: { providerReference: chargeReference, provider: this.payments.name, status: 'pending' }, select: { tenantId: true, orderId: true } });
    if (payment) await this.settle(payment.tenantId, payment.orderId);
  }

  /** The only query over all shops: which payments need work. One failing doesn't stop the rest. */
  async followUp(): Promise<void> {
    const now = this.clock.now().getTime();
    const mine = { provider: this.payments.name, providerReference: { not: null } };
    const query = { orderBy: { createdAt: 'asc' as const }, take: AT_ONCE, select: { tenantId: true, orderId: true } };
    const [unfinished, held] = await Promise.all([
      this.prisma.payment.findMany({
        where: { ...mine, status: 'pending', createdAt: { lt: new Date(now - LEAVE_ALONE_SECONDS * 1000) }, order: { status: 'pending_payment' } },
        ...query,
      }),
      this.prisma.payment.findMany({ where: { ...mine, ...this.due() }, ...query }),
    ]);
    const run = async (work: Promise<void>, orderId: string) => work.catch((error: unknown) => this.logger.error(`Following up the payment of order ${orderId} failed`, error));
    for (const { tenantId, orderId } of unfinished) await run(this.settle(tenantId, orderId), orderId);
    for (const { tenantId, orderId } of held) await run(this.capture(tenantId, orderId), orderId);
  }

  /** Held money that is ours to take: the kitchen accepted, or the bank would soon let go of it. */
  private due() {
    return {
      status: 'authorized' as const,
      refundedAt: null,
      OR: [
        { order: { status: { notIn: ['pending_payment' as const, 'placed' as const, 'cancelled' as const] } } },
        { order: { status: 'placed' as const }, createdAt: { lt: new Date(this.clock.now().getTime() - HOLD_DAYS * 24 * 60 * MINUTE) } },
      ],
    };
  }

  private async capture(tenantId: string, orderId: string): Promise<void> {
    const payment = await this.prisma.payment.findFirst({
      where: { tenantId, orderId, provider: this.payments.name, ...this.due() },
      select: { id: true, providerReference: true, amountPence: true },
    });
    if (!payment?.providerReference) return;
    const status = await this.payments.capture({ idempotencyKey: orderId, chargeReference: payment.providerReference, amountPence: payment.amountPence });
    if (status === 'failed') this.logger.error(`The held money for order ${orderId} is gone`); // staff see it under "Needs attention"
    await this.prisma.payment.updateMany({ where: { tenantId, id: payment.id, status: 'authorized', refundedAt: null }, data: { status } });
  }

  /** Finishes a checkout whose customer didn't come back: they closed the page, or never answered their bank. */
  private async settle(tenantId: string, orderId: string): Promise<void> {
    const payment = await this.prisma.payment.findFirst({
      where: { tenantId, orderId, provider: this.payments.name, status: 'pending', order: { status: 'pending_payment' } },
      select: { providerReference: true, amountPence: true, createdAt: true },
    });
    const reference = payment?.providerReference;
    if (!reference) return;
    // Its collection time and discount code are free for others by now.
    const tooLate = payment.createdAt.getTime() < this.clock.now().getTime() - PENDING_HOLD_MINUTES * MINUTE;
    let result: ChargeResult = await this.payments.check(reference);
    if (tooLate && (result.status === 'open' || result.status === 'action_required')) result = await this.payments.abandon(reference);
    if (result.status === 'open' || result.status === 'action_required') return;
    if (tooLate && result.status !== 'failed') {
      await this.payments.refund({ idempotencyKey: orderId, chargeReference: reference, amountPence: payment.amountPence });
      return this.record(tenantId, orderId, { status: 'failed', reference }, 'Paid too late, so the money went back');
    }
    await this.record(tenantId, orderId, { status: result.status, reference });
  }
}
