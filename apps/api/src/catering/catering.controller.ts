import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { slug } from '../storefront/storefront.schemas.js';
import {
  cateringEnquirySchema,
  enquiryUpdateSchema,
  listEnquiriesSchema,
  type EnquiryDetail,
  type EnquirySummary,
  type EnquiryUpdate,
  type ListEnquiries,
  type NewCateringEnquiry,
} from './catering.schemas.js';
import { CateringService } from './catering.service.js';

/** The customer's side: a public write that answers with nothing but a reference (ADR 0011). */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug/catering-enquiries')
export class CateringEnquiryController {
  constructor(private readonly catering: CateringService) {}

  /** 200, not 201: a repeated request answers with the same enquiry. */
  @Post()
  @HttpCode(200)
  async send(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Body({ schema: cateringEnquirySchema }) body: NewCateringEnquiry,
  ): Promise<{ data: { reference: string } }> {
    return { data: await this.catering.send(tenantSlug, body) };
  }
}

/** The staff side. Admins only, reading too: these are names, phone numbers and email addresses. */
@ApiTags('catering')
@ApiBearerAuth()
@Roles('admin')
@Controller('catering-enquiries')
export class CateringController {
  constructor(private readonly catering: CateringService) {}

  @Get()
  async list(
    @TenantId() tenantId: string,
    @Query({ schema: listEnquiriesSchema }) query: ListEnquiries,
  ): Promise<{ data: { enquiries: EnquirySummary[]; nextCursor: string | null } }> {
    return { data: await this.catering.list(tenantId, query) };
  }

  @Get(':enquiryId')
  async get(@TenantId() tenantId: string, @Param('enquiryId', { schema: uuid }) enquiryId: string): Promise<{ data: EnquiryDetail }> {
    return { data: await this.catering.get(tenantId, enquiryId) };
  }

  @Post(':enquiryId/updates')
  @HttpCode(200)
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param('enquiryId', { schema: uuid }) enquiryId: string,
    @Body({ schema: enquiryUpdateSchema }) body: EnquiryUpdate,
  ): Promise<{ data: EnquiryDetail }> {
    return { data: await this.catering.update(auth, enquiryId, body) };
  }
}
