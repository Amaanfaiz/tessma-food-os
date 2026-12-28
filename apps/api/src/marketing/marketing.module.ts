import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { DiscountsModule } from '../discounts/discounts.module.js';
import { LoyaltyModule } from '../loyalty/loyalty.module.js';
import { MarketingController } from './marketing.controller.js';
import { MarketingService } from './marketing.service.js';
import { MarketingTimer } from './marketing.timer.js';

@Module({ imports: [CollectionModule, DiscountsModule, LoyaltyModule], controllers: [MarketingController], providers: [MarketingService, MarketingTimer] })
export class MarketingModule {}
