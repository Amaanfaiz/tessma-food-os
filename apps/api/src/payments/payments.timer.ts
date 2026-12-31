import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { OrderPaymentsService } from './order-payments.service.js';

const EVERY = 60_000;

/** Follows up payments that nobody finished. Started by main.ts only, so tests decide for themselves when it runs. */
@Injectable()
export class PaymentsTimer implements OnApplicationShutdown {
  private readonly log = new Logger(PaymentsTimer.name);
  private timer: NodeJS.Timeout | undefined;
  private busy = false;

  constructor(private readonly orderPayments: OrderPaymentsService) {}

  start(): void {
    void this.run();
    this.timer = setInterval(() => void this.run(), EVERY);
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  private async run(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.orderPayments.followUp();
    } catch (error) {
      this.log.error('Following up payments failed', error);
    } finally {
      this.busy = false;
    }
  }
}
