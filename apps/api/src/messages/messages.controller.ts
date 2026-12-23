import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { slug } from '../storefront/storefront.schemas.js';
import { sendMessageSchema, type MessageView, type NewMessage, type StaffMessageView } from './messages.schemas.js';
import { MessagesService } from './messages.service.js';

/** The customer writes to their driver. Reading comes with the order itself, as `driverMessages` (ADR 0025). */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug/orders/:orderId/messages')
export class CustomerMessagesController {
  constructor(private readonly messages: MessagesService) {}

  /** 200, not 201: sending the same again answers the same. */
  @Post()
  @HttpCode(200)
  async send(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: sendMessageSchema }) body: NewMessage,
  ): Promise<{ data: MessageView[] }> {
    return { data: await this.messages.send(tenantSlug, orderId, body) };
  }
}

/** Admins only, for complaints: the kitchen has no need to read them. */
@ApiTags('orders')
@ApiBearerAuth()
@Roles('admin')
@Controller('orders/:orderId/messages')
export class StaffMessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  async list(@TenantId() tenantId: string, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: StaffMessageView[] }> {
    return { data: await this.messages.forStaff(tenantId, orderId) };
  }
}
