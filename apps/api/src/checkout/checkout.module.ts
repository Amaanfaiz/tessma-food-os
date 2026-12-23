import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { CustomersModule } from '../customers/customers.module.js';
import { DiscountsModule } from '../discounts/discounts.module.js';
import { LoyaltyModule } from '../loyalty/loyalty.module.js';
import { StorefrontModule } from '../storefront/storefront.module.js';
import { CheckoutController } from './checkout.controller.js';
import { CheckoutService } from './checkout.service.js';
import { createPaymentProvider, PaymentProvider } from './payment-provider.js';

@Module({
  imports: [StorefrontModule, CollectionModule, CustomersModule, DiscountsModule, LoyaltyModule],
  controllers: [CheckoutController],
  providers: [CheckoutService, { provide: PaymentProvider, useFactory: () => createPaymentProvider(process.env) }],
})
export class CheckoutModule {}
