import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { tillOrderSchema, type TillMenu, type TillOrder, type TillReceipt } from './till.schemas.js';
import { TillService } from './till.service.js';

/** For admins and the kitchen's own staff: taking orders is their job, so this isn't admin only (ADR 0022). */
@ApiTags('till')
@ApiBearerAuth()
@Controller('locations/:locationId/till')
export class TillController {
  constructor(private readonly till: TillService) {}

  @Get('menu')
  async menu(@TenantId() tenantId: string, @Param('locationId', { schema: uuid }) locationId: string): Promise<{ data: TillMenu }> {
    return { data: await this.till.menu(tenantId, locationId) };
  }

  @HttpCode(200)
  @Post('orders')
  async place(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: tillOrderSchema }) body: TillOrder,
  ): Promise<{ data: TillReceipt }> {
    return { data: await this.till.place(auth, locationId, body) };
  }
}
