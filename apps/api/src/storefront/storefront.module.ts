import { Module } from '@nestjs/common';
import { DiscountsModule } from '../discounts/discounts.module.js';
import { BasketService } from './basket.service.js';
import { StorefrontController } from './storefront.controller.js';
import { StorefrontService } from './storefront.service.js';

@Module({
  imports: [DiscountsModule],
  controllers: [StorefrontController],
  providers: [StorefrontService, BasketService],
  exports: [BasketService],
})
export class StorefrontModule {}
