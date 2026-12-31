import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import type { TillReceipt } from '../till/till.schemas.js';
import { TillService } from '../till/till.service.js';
import {
  changeTableSchema,
  newTableSchema,
  payBillSchema,
  roundSchema,
  type ChangeTable,
  type Floor,
  type NewTable,
  type PaidBill,
  type PayBill,
  type Round,
  type TableDetail,
  type TableDto,
} from './tables.schemas.js';
import { TablesService } from './tables.service.js';

/** Admins and the kitchen's managers set the tables up. Waiting on them is for the kitchen's own staff too, like the till (ADR 0028). */
@ApiTags('tables')
@ApiBearerAuth()
@Controller('locations/:locationId/tables')
export class TablesController {
  constructor(
    private readonly tables: TablesService,
    private readonly till: TillService,
  ) {}

  @Get()
  async floor(@TenantId() tenantId: string, @Param('locationId', { schema: uuid }) locationId: string): Promise<{ data: Floor }> {
    return { data: await this.tables.floor(tenantId, locationId) };
  }

  @Get(':tableId')
  async detail(@TenantId() tenantId: string, @Param('locationId', { schema: uuid }) locationId: string, @Param('tableId', { schema: uuid }) tableId: string): Promise<{ data: TableDetail }> {
    return { data: await this.tables.detail(tenantId, locationId, tableId) };
  }

  @Roles('admin', 'manager')
  @Post()
  async add(@CurrentAuth() auth: AuthContext, @Param('locationId', { schema: uuid }) locationId: string, @Body({ schema: newTableSchema }) body: NewTable): Promise<{ data: TableDto }> {
    return { data: await this.tables.add(auth, locationId, body) };
  }

  @Roles('admin', 'manager')
  @Patch(':tableId')
  async change(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Param('tableId', { schema: uuid }) tableId: string,
    @Body({ schema: changeTableSchema }) body: ChangeTable,
  ): Promise<{ data: TableDto }> {
    return { data: await this.tables.change(auth, locationId, tableId, body) };
  }

  @HttpCode(200)
  @Post(':tableId/orders')
  async send(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Param('tableId', { schema: uuid }) tableId: string,
    @Body({ schema: roundSchema }) body: Round,
  ): Promise<{ data: TillReceipt }> {
    return { data: await this.till.place(auth, locationId, { ...body, kind: 'table', tableId, payment: 'later' }) };
  }

  @HttpCode(200)
  @Post(':tableId/bills/:billId/payment')
  async pay(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Param('tableId', { schema: uuid }) tableId: string,
    @Param('billId', { schema: uuid }) billId: string,
    @Body({ schema: payBillSchema }) body: PayBill,
  ): Promise<{ data: PaidBill }> {
    return { data: await this.tables.pay(auth, locationId, tableId, billId, body) };
  }
}
