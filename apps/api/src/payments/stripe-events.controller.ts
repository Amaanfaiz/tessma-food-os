import { Controller, Headers, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../auth/decorators.js';
import { ApiError } from '../common/api-error.js';
import { OrderPaymentsService } from './order-payments.service.js';
import { PaymentProvider } from './payment-provider.js';

/** Stripe's messages (a webhook). Public, so the signature decides: it can only be made with our own webhook secret. */
@ApiExcludeController()
@Public()
@Controller('payments/stripe/events')
export class StripeEventsController {
  constructor(
    private readonly payments: PaymentProvider,
    private readonly orderPayments: OrderPaymentsService,
  ) {}

  /** An error makes Stripe send it again later. */
  @Post()
  @HttpCode(200)
  async receive(@Req() request: RawBodyRequest<Request>, @Headers('stripe-signature') signature = ''): Promise<{ data: { received: true } }> {
    let reference: string | null;
    try {
      reference = this.payments.readEvent(request.rawBody ?? Buffer.alloc(0), signature);
    } catch {
      throw ApiError.notFound('Page'); // no hint about what was wrong with it
    }
    if (reference) await this.orderPayments.changed(reference);
    return { data: { received: true } };
  }
}
