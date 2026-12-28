import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { MarketingService } from './marketing.service.js';

const EVERY = 15 * 60_000;

/** Prepares the messages of every shop. Started by main.ts only, so tests decide for themselves when it runs. */
@Injectable()
export class MarketingTimer implements OnApplicationShutdown {
  private readonly log = new Logger(MarketingTimer.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly marketing: MarketingService,
  ) {}

  start(): void {
    void this.runAll();
    this.timer = setInterval(() => void this.runAll(), EVERY);
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  /** The only query over all shops: which ones have work. Each is then done on its own, and one failing doesn't stop the rest. */
  async runAll(): Promise<void> {
    try {
      const shops = await this.prisma.marketingRule.findMany({ where: { isActive: true }, distinct: ['tenantId'], select: { tenantId: true } });
      for (const { tenantId } of shops) {
        await this.marketing.prepare(tenantId).catch((error: unknown) => this.log.error(`Preparing messages failed for ${tenantId}`, error));
      }
    } catch (error) {
      this.log.error('Preparing messages failed', error);
    }
  }
}
