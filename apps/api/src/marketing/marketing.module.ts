import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { DiscountsModule } from '../discounts/discounts.module.js';
import { LoyaltyModule } from '../loyalty/loyalty.module.js';
import { CampaignsController } from './campaigns.controller.js';
import { CampaignsService } from './campaigns.service.js';
import { MarketingController } from './marketing.controller.js';
import { MarketingService } from './marketing.service.js';
import { MarketingTimer } from './marketing.timer.js';

@Module({ imports: [CollectionModule, DiscountsModule, LoyaltyModule], controllers: [CampaignsController, MarketingController], providers: [CampaignsService, MarketingService, MarketingTimer] })
export class MarketingModule {}
