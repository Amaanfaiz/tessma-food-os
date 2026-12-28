import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import type { MarketingKind } from '../generated/prisma/enums.js';
import { listMessagesSchema, marketingKind, marketingRuleSchema, type ListMessages, type MarketingRuleInput, type MarketingView, type PreparedPage } from './marketing.schemas.js';
import { MarketingService } from './marketing.service.js';

/** Automatic messages (ADR 0029). Admins only, reading too: names of customers. Nothing is sent. */
@ApiTags('marketing')
@ApiBearerAuth()
@Roles('admin')
@Controller('marketing')
export class MarketingController {
  constructor(private readonly marketing: MarketingService) {}

  @Get()
  async get(@TenantId() tenantId: string): Promise<{ data: MarketingView }> {
    return { data: await this.marketing.view(tenantId) };
  }

  @Put('rules/:kind')
  async update(@CurrentAuth() auth: AuthContext, @Param('kind', { schema: marketingKind }) kind: MarketingKind, @Body({ schema: marketingRuleSchema }) body: MarketingRuleInput): Promise<{ data: MarketingView }> {
    return { data: await this.marketing.update(auth, kind, body) };
  }

  @Post('run')
  @HttpCode(200)
  async run(@CurrentAuth() auth: AuthContext): Promise<{ data: { prepared: number } }> {
    return { data: await this.marketing.runNow(auth) };
  }

  @Get('messages')
  async messages(@TenantId() tenantId: string, @Query({ schema: listMessagesSchema }) query: ListMessages): Promise<{ data: PreparedPage }> {
    return { data: await this.marketing.messages(tenantId, query) };
  }
}
