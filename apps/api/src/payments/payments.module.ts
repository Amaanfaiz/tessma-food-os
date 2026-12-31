import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { OrderPaymentsService } from './order-payments.service.js';
import { createPaymentProvider, PaymentProvider } from './payment-provider.js';
import { PaymentsTimer } from './payments.timer.js';
import { StripeEventsController } from './stripe-events.controller.js';

@Module({
  imports: [CollectionModule],
  controllers: [StripeEventsController],
  providers: [{ provide: PaymentProvider, useFactory: () => createPaymentProvider(process.env) }, OrderPaymentsService, PaymentsTimer],
  exports: [PaymentProvider, OrderPaymentsService],
})
export class PaymentsModule {}
