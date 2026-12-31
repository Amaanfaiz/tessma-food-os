import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { campaignSchema, releaseSchema, type CampaignInput, type CampaignSummary, type CampaignView, type Release } from './campaigns.schemas.js';
import { CampaignsService } from './campaigns.service.js';

/** Offers to everyone who said yes (ADR 0038). Admins only. Nothing is really sent. */
@ApiTags('marketing')
@ApiBearerAuth()
@Roles('admin')
@Controller('marketing/campaigns')
export class CampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  async list(@TenantId() tenantId: string): Promise<{ data: CampaignSummary[] }> {
    return { data: await this.campaigns.list(tenantId) };
  }

  @Get(':campaignId')
  async get(@TenantId() tenantId: string, @Param('campaignId', { schema: uuid }) id: string): Promise<{ data: CampaignView }> {
    return { data: await this.campaigns.get(tenantId, id) };
  }

  @Post()
  async create(@CurrentAuth() auth: AuthContext, @Body({ schema: campaignSchema }) body: CampaignInput): Promise<{ data: CampaignView }> {
    return { data: await this.campaigns.create(auth, body) };
  }

  @Put(':campaignId')
  async update(@CurrentAuth() auth: AuthContext, @Param('campaignId', { schema: uuid }) id: string, @Body({ schema: campaignSchema }) body: CampaignInput): Promise<{ data: CampaignView }> {
    return { data: await this.campaigns.update(auth, id, body) };
  }

  @Post(':campaignId/release')
  @HttpCode(200)
  async release(@CurrentAuth() auth: AuthContext, @Param('campaignId', { schema: uuid }) id: string, @Body({ schema: releaseSchema }) body: Release): Promise<{ data: CampaignView }> {
    return { data: await this.campaigns.release(auth, id, body) };
  }

  @Post(':campaignId/stop')
  @HttpCode(200)
  async stop(@CurrentAuth() auth: AuthContext, @Param('campaignId', { schema: uuid }) id: string): Promise<{ data: CampaignView }> {
    return { data: await this.campaigns.stop(auth, id) };
  }
}
