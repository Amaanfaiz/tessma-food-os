import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles } from '../auth/decorators.js';
import { sendMessageSchema, type NewMessage } from '../messages/messages.schemas.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { returnSchema, type DriverBoard, type ReturnOrder } from './driver.schemas.js';
import { DriverService } from './driver.service.js';

/** The only routes a driver may call, besides their own account (ADR 0020). Each step answers with the new board. */
@ApiTags('driver')
@ApiBearerAuth()
@Roles('driver')
@Controller('driver/orders')
export class DriverController {
  constructor(private readonly driver: DriverService) {}

  @Get()
  async board(@CurrentAuth() auth: AuthContext): Promise<{ data: DriverBoard }> {
    return { data: await this.driver.board(auth) };
  }

  @HttpCode(200)
  @Post(':orderId/take')
  async take(@CurrentAuth() auth: AuthContext, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: DriverBoard }> {
    return { data: await this.driver.take(auth, orderId) };
  }

  @HttpCode(200)
  @Post(':orderId/delivered')
  async delivered(@CurrentAuth() auth: AuthContext, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: DriverBoard }> {
    return { data: await this.driver.delivered(auth, orderId) };
  }

  @HttpCode(200)
  @Post(':orderId/return')
  async giveBack(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: returnSchema }) body: ReturnOrder,
  ): Promise<{ data: DriverBoard }> {
    return { data: await this.driver.giveBack(auth, orderId, body) };
  }

  @HttpCode(200)
  @Post(':orderId/messages')
  async write(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: sendMessageSchema }) body: NewMessage,
  ): Promise<{ data: DriverBoard }> {
    return { data: await this.driver.write(auth, orderId, body) };
  }
}
