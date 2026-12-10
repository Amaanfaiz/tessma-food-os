import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import * as S from './menu.schemas.js';
import {
  MenuService,
  type CategoryDto,
  type MenuDto,
  type ModifierDto,
  type ModifierGroupDto,
  type ProductDto,
  type TaxRateDto,
} from './menu.service.js';

/** Reading the menu: any signed-in member of staff. Changing it (including allergens): admins only. */
@ApiTags('menu')
@ApiBearerAuth()
@Controller()
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  @Get('tax-rates')
  async listTaxRates(@TenantId() tenantId: string): Promise<{ data: TaxRateDto[] }> {
    return { data: await this.menu.listTaxRates(tenantId) };
  }

  @Roles('admin')
  @Post('tax-rates')
  async createTaxRate(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: S.createTaxRateSchema }) body: S.CreateTaxRate,
  ): Promise<{ data: TaxRateDto }> {
    return { data: await this.menu.createTaxRate(auth, body) };
  }

  /** The brand's whole menu: categories with products, and its option groups. */
  @Get('brands/:brandId/menu')
  async getMenu(@TenantId() tenantId: string, @Param('brandId', { schema: S.uuid }) brandId: string): Promise<{ data: MenuDto }> {
    return { data: await this.menu.getMenu(tenantId, brandId) };
  }

  @Roles('admin')
  @Post('brands/:brandId/categories')
  async createCategory(
    @CurrentAuth() auth: AuthContext,
    @Param('brandId', { schema: S.uuid }) brandId: string,
    @Body({ schema: S.createCategorySchema }) body: S.CreateCategory,
  ): Promise<{ data: CategoryDto }> {
    return { data: await this.menu.createCategory(auth, brandId, body) };
  }

  @Roles('admin')
  @Patch('categories/:categoryId')
  async updateCategory(
    @CurrentAuth() auth: AuthContext,
    @Param('categoryId', { schema: S.uuid }) categoryId: string,
    @Body({ schema: S.updateCategorySchema }) body: S.UpdateCategory,
  ): Promise<{ data: CategoryDto }> {
    return { data: await this.menu.updateCategory(auth, categoryId, body) };
  }

  @Get('products/:productId')
  async getProduct(@TenantId() tenantId: string, @Param('productId', { schema: S.uuid }) productId: string): Promise<{ data: ProductDto }> {
    return { data: await this.menu.getProduct(tenantId, productId) };
  }

  @Roles('admin')
  @Post('brands/:brandId/products')
  async createProduct(
    @CurrentAuth() auth: AuthContext,
    @Param('brandId', { schema: S.uuid }) brandId: string,
    @Body({ schema: S.createProductSchema }) body: S.CreateProduct,
  ): Promise<{ data: ProductDto }> {
    return { data: await this.menu.createProduct(auth, brandId, body) };
  }

  @Roles('admin')
  @Patch('products/:productId')
  async updateProduct(
    @CurrentAuth() auth: AuthContext,
    @Param('productId', { schema: S.uuid }) productId: string,
    @Body({ schema: S.updateProductSchema }) body: S.UpdateProduct,
  ): Promise<{ data: ProductDto }> {
    return { data: await this.menu.updateProduct(auth, productId, body) };
  }

  @Roles('admin')
  @Post('brands/:brandId/modifier-groups')
  async createModifierGroup(
    @CurrentAuth() auth: AuthContext,
    @Param('brandId', { schema: S.uuid }) brandId: string,
    @Body({ schema: S.createModifierGroupSchema }) body: S.CreateModifierGroup,
  ): Promise<{ data: ModifierGroupDto }> {
    return { data: await this.menu.createModifierGroup(auth, brandId, body) };
  }

  @Roles('admin')
  @Patch('modifier-groups/:groupId')
  async updateModifierGroup(
    @CurrentAuth() auth: AuthContext,
    @Param('groupId', { schema: S.uuid }) groupId: string,
    @Body({ schema: S.updateModifierGroupSchema }) body: S.UpdateModifierGroup,
  ): Promise<{ data: ModifierGroupDto }> {
    return { data: await this.menu.updateModifierGroup(auth, groupId, body) };
  }

  @Roles('admin')
  @Post('modifier-groups/:groupId/modifiers')
  async createModifier(
    @CurrentAuth() auth: AuthContext,
    @Param('groupId', { schema: S.uuid }) groupId: string,
    @Body({ schema: S.createModifierSchema }) body: S.CreateModifier,
  ): Promise<{ data: ModifierDto }> {
    return { data: await this.menu.createModifier(auth, groupId, body) };
  }

  @Roles('admin')
  @Patch('modifiers/:modifierId')
  async updateModifier(
    @CurrentAuth() auth: AuthContext,
    @Param('modifierId', { schema: S.uuid }) modifierId: string,
    @Body({ schema: S.updateModifierSchema }) body: S.UpdateModifier,
  ): Promise<{ data: ModifierDto }> {
    return { data: await this.menu.updateModifier(auth, modifierId, body) };
  }
}
