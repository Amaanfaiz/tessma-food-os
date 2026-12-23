import { Module } from '@nestjs/common';
import { createPaymentProvider, PaymentProvider } from './payment-provider.js';

@Module({
  providers: [{ provide: PaymentProvider, useFactory: () => createPaymentProvider(process.env) }],
  exports: [PaymentProvider],
})
export class PaymentsModule {}
