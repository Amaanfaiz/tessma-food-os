import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CampaignsService } from './campaigns.service.js';
import { MarketingService } from './marketing.service.js';

const EVERY = 15 * 60_000;
/** An offer planned for 17:00 should go at 17:00. */
const OFFERS_EVERY = 60_000;

/** Prepares the messages of every shop. Started by main.ts only, so tests decide for themselves when it runs. */
@Injectable()
export class MarketingTimer implements OnApplicationShutdown {
  private readonly log = new Logger(MarketingTimer.name);
  private timers: NodeJS.Timeout[] = [];
  private busy = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly marketing: MarketingService,
    private readonly campaigns: CampaignsService,
  ) {}

  start(): void {
    void this.runAll();
    void this.runOffers();
    this.timers = [setInterval(() => void this.runAll(), EVERY), setInterval(() => void this.runOffers(), OFFERS_EVERY)];
  }

  onApplicationShutdown(): void {
    this.timers.forEach(clearInterval);
  }

  /** Offers whose time has come, or that a restart interrupted. */
  async runOffers(): Promise<void> {
    if (this.busy) return; // thousands of messages can take longer than a minute
    this.busy = true;
    try {
      for (const { tenantId, id } of await this.campaigns.due()) {
        await this.campaigns.prepare(tenantId, id).catch((error: unknown) => this.log.error(`Preparing offer ${id} failed`, error));
      }
    } catch (error) {
      this.log.error('Preparing offers failed', error);
    } finally {
      this.busy = false;
    }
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
