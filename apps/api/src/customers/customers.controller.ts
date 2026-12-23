import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { Public } from '../auth/decorators.js';
import { slug } from '../storefront/storefront.schemas.js';
import { CurrentCustomer, CustomerGuard } from './customer.guard.js';
import {
  customerOrdersSchema,
  customerPasswordSchema,
  customerSignInSchema,
  deleteAccountSchema,
  detailsSchema,
  offersSchema,
  signUpSchema,
  type CustomerOrdersQuery,
  type Details,
  type Offers,
  type SignUp,
} from './customers.schemas.js';
import type { OfferWording } from './offer-consent.js';
import { CustomersService, type CustomerContext, type CustomerDto, type CustomerOrdersPage, type CustomerSessionDto } from './customers.service.js';

/** Getting in: no session yet. */
@ApiTags('customer account')
@Public()
@Controller('storefront/:tenantSlug/account')
export class CustomerSignInController {
  constructor(private readonly customers: CustomersService) {}

  /** Creates an account and signs in (30 days). */
  @Post('sign-up')
  async signUp(@Param('tenantSlug', { schema: slug }) tenantSlug: string, @Body({ schema: signUpSchema }) body: SignUp): Promise<{ data: CustomerSessionDto }> {
    return { data: await this.customers.signUp(tenantSlug, body) };
  }

  /** The exact text next to the boxes for offers, and its version (ADR 0023). */
  @Get('offer-wording')
  async offerWording(@Param('tenantSlug', { schema: slug }) tenantSlug: string): Promise<{ data: OfferWording }> {
    return { data: await this.customers.offerWording(tenantSlug) };
  }

  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Body({ schema: customerSignInSchema }) body: z.infer<typeof customerSignInSchema>,
  ): Promise<{ data: CustomerSessionDto }> {
    return { data: await this.customers.signIn(tenantSlug, body.email, body.password) };
  }
}

/** Your own account. @Public() switches off the staff guard; CustomerGuard takes its place. */
@ApiTags('customer account')
@ApiBearerAuth()
@Public()
@UseGuards(CustomerGuard)
@Controller('storefront/:tenantSlug/account')
export class CustomerAccountController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  async me(@CurrentCustomer() customer: CustomerContext): Promise<{ data: CustomerDto }> {
    return { data: await this.customers.me(customer) };
  }

  @Put()
  async update(@CurrentCustomer() customer: CustomerContext, @Body({ schema: detailsSchema }) body: Details): Promise<{ data: CustomerDto }> {
    return { data: await this.customers.update(customer, body) };
  }

  /** Yes or no to offers by email and by text. */
  @Put('offers')
  async setOffers(@CurrentCustomer() customer: CustomerContext, @Body({ schema: offersSchema }) body: Offers): Promise<{ data: CustomerDto }> {
    return { data: await this.customers.setOffers(customer, body) };
  }

  /** Orders made with this account, newest first. */
  @Get('orders')
  async orders(@CurrentCustomer() customer: CustomerContext, @Query({ schema: customerOrdersSchema }) query: CustomerOrdersQuery): Promise<{ data: CustomerOrdersPage }> {
    return { data: await this.customers.orders(customer, query) };
  }

  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOut(@CurrentCustomer() customer: CustomerContext): Promise<void> {
    await this.customers.signOut(customer);
  }

  /** Signs you out everywhere else. */
  @Post('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async changePassword(
    @CurrentCustomer() customer: CustomerContext,
    @Body({ schema: customerPasswordSchema }) body: z.infer<typeof customerPasswordSchema>,
  ): Promise<void> {
    await this.customers.changePassword(customer, body.currentPassword, body.newPassword);
  }

  /** Deletes the account for good. A POST, because it needs the password. */
  @Post('delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentCustomer() customer: CustomerContext, @Body({ schema: deleteAccountSchema }) body: z.infer<typeof deleteAccountSchema>): Promise<void> {
    await this.customers.remove(customer, body.password);
  }
}
