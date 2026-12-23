import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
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
import { CateringMenuService } from './catering-menu.service.js';
import { CateringService } from './catering.service.js';
import type { QuotePrice } from './quote-price.js';
import {
  answerSchema,
  itemSchema,
  newItemSchema,
  newQuoteSchema,
  previewSchema,
  quoteToken,
  settingsSchema,
  type Answer,
  type CateringItemView,
  type CateringMenu,
  type ItemChange,
  type NewItem,
  type NewQuote,
  type PublicQuote,
  type QuoteChoice,
  type QuoteSettings,
} from './quotes.schemas.js';
import { QuotesService } from './quotes.service.js';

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

/** A quote by its private link: no sign-in, so it says nothing about the person (ADR 0024). */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug/catering-quotes/:token')
export class CateringQuoteController {
  constructor(private readonly quotes: QuotesService) {}

  @Get()
  async view(@Param('tenantSlug', { schema: slug }) tenantSlug: string, @Param('token', { schema: quoteToken }) token: string): Promise<{ data: PublicQuote }> {
    return { data: await this.quotes.view(tenantSlug, token) };
  }

  @Post('answer')
  @HttpCode(200)
  async answer(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('token', { schema: quoteToken }) token: string,
    @Body({ schema: answerSchema }) body: Answer,
  ): Promise<{ data: PublicQuote }> {
    return { data: await this.quotes.answer(tenantSlug, token, body) };
  }
}

/** Packages, extras and the rules for quotes. Admins only. */
@ApiTags('catering')
@ApiBearerAuth()
@Roles('admin')
@Controller('catering-menu')
export class CateringMenuController {
  constructor(private readonly menu: CateringMenuService) {}

  @Get()
  async get(@TenantId() tenantId: string): Promise<{ data: CateringMenu }> {
    return { data: await this.menu.get(tenantId) };
  }

  @Post('items')
  async add(@CurrentAuth() auth: AuthContext, @Body({ schema: newItemSchema }) body: NewItem): Promise<{ data: CateringItemView }> {
    return { data: await this.menu.add(auth, body) };
  }

  @Put('items/:itemId')
  async change(
    @CurrentAuth() auth: AuthContext,
    @Param('itemId', { schema: uuid }) itemId: string,
    @Body({ schema: itemSchema }) body: ItemChange,
  ): Promise<{ data: CateringItemView }> {
    return { data: await this.menu.change(auth, itemId, body) };
  }

  @Put('settings')
  async saveSettings(@CurrentAuth() auth: AuthContext, @Body({ schema: settingsSchema }) body: QuoteSettings): Promise<{ data: QuoteSettings }> {
    return { data: await this.menu.saveSettings(auth, body) };
  }
}

/** The staff side. Admins only, reading too: these are names, phone numbers and email addresses. */
@ApiTags('catering')
@ApiBearerAuth()
@Roles('admin')
@Controller('catering-enquiries')
export class CateringController {
  constructor(
    private readonly catering: CateringService,
    private readonly quotes: QuotesService,
  ) {}

  /** What a quote would cost. Saves nothing. */
  @Post(':enquiryId/quotes/preview')
  @HttpCode(200)
  async preview(
    @TenantId() tenantId: string,
    @Param('enquiryId', { schema: uuid }) enquiryId: string,
    @Body({ schema: previewSchema }) body: QuoteChoice,
  ): Promise<{ data: QuotePrice }> {
    return { data: await this.quotes.preview(tenantId, enquiryId, body) };
  }

  @Post(':enquiryId/quotes')
  async quote(@CurrentAuth() auth: AuthContext, @Param('enquiryId', { schema: uuid }) enquiryId: string, @Body({ schema: newQuoteSchema }) body: NewQuote): Promise<{ data: EnquiryDetail }> {
    await this.quotes.create(auth, enquiryId, body);
    return { data: await this.catering.get(auth.tenantId, enquiryId) };
  }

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
