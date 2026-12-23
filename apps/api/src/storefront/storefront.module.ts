import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module.js';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { DiscountsModule } from '../discounts/discounts.module.js';
import { LoyaltyModule } from '../loyalty/loyalty.module.js';
import { BasketService } from './basket.service.js';
import { StorefrontController } from './storefront.controller.js';
import { StorefrontService } from './storefront.service.js';

@Module({
  imports: [CustomersModule, DeliveryModule, DiscountsModule, LoyaltyModule],
  controllers: [StorefrontController],
  providers: [StorefrontService, BasketService],
  exports: [BasketService, StorefrontService],
})
export class StorefrontModule {}
