import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public, Roles } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { slug } from '../storefront/storefront.schemas.js';
import {
  handleFeedbackSchema,
  listFeedbackSchema,
  sendFeedbackSchema,
  type FeedbackPage,
  type FeedbackView,
  type HandleFeedback,
  type ListFeedback,
  type NewFeedback,
} from './feedback.schemas.js';
import { FeedbackService } from './feedback.service.js';

/** The customer's side: a public write for whoever holds the order's (unguessable) id (ADR 0013). */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug/orders/:orderId/feedback')
export class CustomerFeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  /** 200, not 201: sending the same again answers the same. */
  @Post()
  @HttpCode(200)
  async send(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: sendFeedbackSchema }) body: NewFeedback,
  ): Promise<{ data: { sent: true } }> {
    await this.feedback.send(tenantSlug, orderId, body);
    return { data: { sent: true } };
  }
}

/** The staff side. Not for kitchen staff: people write names and complaints in comments. */
@ApiTags('feedback')
@ApiBearerAuth()
@Roles('admin', 'manager')
@Controller('feedback')
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Get()
  async list(@CurrentAuth() auth: AuthContext, @Query({ schema: listFeedbackSchema }) query: ListFeedback): Promise<{ data: FeedbackPage }> {
    return { data: await this.feedback.list(auth, query) };
  }

  @Post(':feedbackId/handled')
  @HttpCode(200)
  async handle(
    @CurrentAuth() auth: AuthContext,
    @Param('feedbackId', { schema: uuid }) feedbackId: string,
    @Body({ schema: handleFeedbackSchema }) body: HandleFeedback,
  ): Promise<{ data: FeedbackView }> {
    return { data: await this.feedback.handle(auth, feedbackId, body) };
  }
}
