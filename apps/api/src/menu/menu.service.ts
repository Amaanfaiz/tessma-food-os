import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError, withWriteErrors } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Allergen, Diet, FoodPhoto, FoodPicture, Spice } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  MIN_MAX,
  type CreateCategory,
  type CreateModifier,
  type CreateModifierGroup,
  type CreateProduct,
  type CreateTaxRate,
  type UpdateCategory,
  type UpdateModifier,
  type UpdateModifierGroup,
  type UpdateProduct,
} from './menu.schemas.js';

export interface TaxRateDto {
  id: string;
  name: string;
  rateBps: number;
  isActive: boolean;
}
export interface CategoryDto {
  id: string;
  brandId: string;
  name: string;
  sortOrder: number;
}
export interface ProductDto {
  id: string;
  brandId: string;
  categoryId: string;
  name: string;
  description: string;
  pricePence: number;
  taxRateId: string;
  vatRateBps: number;
  allergens: Allergen[];
  /** Confirmed only. Empty = nobody has confirmed anything. */
  diets: Diet[];
  spice: Spice[];
  picture: FoodPicture | null;
  photo: FoodPhoto | null;
  isAvailable: boolean;
  sortOrder: number;
  modifierGroupIds: string[];
}
export interface ModifierDto {
  id: string;
  name: string;
  priceDeltaPence: number;
  allergens: Allergen[];
  isAvailable: boolean;
  sortOrder: number;
}
export interface ModifierGroupDto {
  id: string;
  brandId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  modifiers: ModifierDto[];
}
export interface MenuDto {
  brandId: string;
  categories: (CategoryDto & { products: ProductDto[] })[];
  modifierGroups: ModifierGroupDto[];
}

const taxRateSelect = { id: true, name: true, rateBps: true, isActive: true } as const;
const categorySelect = { id: true, brandId: true, name: true, sortOrder: true } as const;
const modifierSelect = { id: true, name: true, priceDeltaPence: true, allergens: true, isAvailable: true, sortOrder: true } as const;
const productSelect = {
  id: true,
  brandId: true,
  categoryId: true,
  name: true,
  description: true,
  pricePence: true,
  taxRateId: true,
  allergens: true,
  diets: true,
  spice: true,
  picture: true,
  photo: true,
  isAvailable: true,
  sortOrder: true,
  taxRate: { select: { rateBps: true } },
  modifierGroups: { select: { groupId: true }, orderBy: { sortOrder: 'asc' } },
} as const satisfies Prisma.ProductSelect;
const groupSelect = {
  id: true,
  brandId: true,
  name: true,
  minSelect: true,
  maxSelect: true,
  sortOrder: true,
  modifiers: { select: modifierSelect, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] },
} as const satisfies Prisma.ModifierGroupSelect;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;
const toProductDto = ({ taxRate, modifierGroups, ...p }: ProductRow): ProductDto => ({
  ...p,
  vatRateBps: taxRate.rateBps,
  modifierGroupIds: modifierGroups.map((g) => g.groupId),
});

/** Animal products among the allergens, which a diet rules out. */
const NEVER_IN: Record<Diet, Allergen[]> = {
  vegetarian: ['fish', 'crustaceans', 'molluscs'],
  vegan: ['fish', 'crustaceans', 'molluscs', 'milk', 'eggs'],
  halal: [],
};
/** Somebody made a mistake in one of the two lists, so neither is saved. */
function requireDietsFit(diets: Diet[], allergens: Allergen[]): void {
  for (const diet of ['vegetarian', 'vegan'] as const) {
    const found = diets.includes(diet) ? NEVER_IN[diet].filter((a) => allergens.includes(a)) : [];
    if (found.length > 0) {
      const message = `A dish with ${found.join(' and ')} can’t be ${diet}. Check the diets and the allergens.`;
      throw new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [{ path: 'diets', message }]);
    }
  }
}

type Tx = Prisma.TransactionClient;
const byOrderThenName = [{ sortOrder: 'asc' as const }, { name: 'asc' as const }];

/**
 * Tax rates, categories, products and option groups (modifier groups) for a brand. Every query is
 * scoped to the signed-in user's tenant; references between records must also stay inside one
 * brand (a burger brand's product can't use a biryani brand's category). Other tenants' records
 * are reported as not found. Every change is audited in the same transaction.
 */
@Injectable()
export class MenuService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ---------- Tax rates ----------

  listTaxRates(tenantId: string): Promise<TaxRateDto[]> {
    return this.prisma.taxRate.findMany({ where: { tenantId }, select: taxRateSelect, orderBy: { name: 'asc' } });
  }

  createTaxRate(auth: AuthContext, input: CreateTaxRate): Promise<TaxRateDto> {
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          const rate = await tx.taxRate.create({ data: { ...input, tenantId: auth.tenantId }, select: taxRateSelect });
          await this.record(tx, auth, 'tax_rate.created', 'tax_rate', rate.id, input);
          return rate;
        }),
      { notFound: 'Tax rate', conflict: 'A tax rate with this name already exists.' },
    );
  }

  // ---------- Whole menu ----------

  async getMenu(tenantId: string, brandId: string): Promise<MenuDto> {
    await this.requireBrand(this.prisma, tenantId, brandId);
    const [categories, groups] = await Promise.all([
      this.prisma.category.findMany({
        where: { tenantId, brandId },
        orderBy: byOrderThenName,
        select: { ...categorySelect, products: { select: productSelect, orderBy: byOrderThenName } },
      }),
      this.prisma.modifierGroup.findMany({ where: { tenantId, brandId }, orderBy: byOrderThenName, select: groupSelect }),
    ]);
    return {
      brandId,
      categories: categories.map(({ products, ...c }) => ({ ...c, products: products.map(toProductDto) })),
      modifierGroups: groups,
    };
  }

  // ---------- Categories ----------

  createCategory(auth: AuthContext, brandId: string, input: CreateCategory): Promise<CategoryDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.requireBrand(tx, auth.tenantId, brandId);
      const category = await tx.category.create({ data: { ...input, tenantId: auth.tenantId, brandId }, select: categorySelect });
      await this.record(tx, auth, 'category.created', 'category', category.id, input);
      return category;
    });
  }

  updateCategory(auth: AuthContext, categoryId: string, input: UpdateCategory): Promise<CategoryDto> {
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          const category = await tx.category.update({
            where: { tenantId_id: { tenantId: auth.tenantId, id: categoryId } },
            data: input,
            select: categorySelect,
          });
          await this.record(tx, auth, 'category.updated', 'category', category.id, input);
          return category;
        }),
      { notFound: 'Category' },
    );
  }

  // ---------- Products ----------

  async getProduct(tenantId: string, productId: string): Promise<ProductDto> {
    const row = await this.prisma.product.findFirst({ where: { tenantId, id: productId }, select: productSelect });
    if (!row) throw ApiError.notFound('Product');
    return toProductDto(row);
  }

  createProduct(auth: AuthContext, brandId: string, input: CreateProduct): Promise<ProductDto> {
    const { tenantId } = auth;
    const { modifierGroupIds, allergensConfirmed: _confirmed, ...fields } = input;
    requireDietsFit(fields.diets, fields.allergens);
    return this.prisma.$transaction(async (tx) => {
      await this.requireBrand(tx, tenantId, brandId);
      await this.requireCategory(tx, tenantId, brandId, fields.categoryId);
      await this.requireTaxRate(tx, tenantId, fields.taxRateId);
      await this.requireGroups(tx, tenantId, brandId, modifierGroupIds);
      const product = await tx.product.create({ data: { ...fields, tenantId, brandId }, select: { id: true } });
      await this.linkGroups(tx, tenantId, product.id, modifierGroupIds);
      await this.record(tx, auth, 'product.created', 'product', product.id, input);
      return toProductDto(await tx.product.findFirstOrThrow({ where: { tenantId, id: product.id }, select: productSelect }));
    });
  }

  updateProduct(auth: AuthContext, productId: string, input: UpdateProduct): Promise<ProductDto> {
    const { tenantId } = auth;
    const { modifierGroupIds, allergensConfirmed: _confirmed, ...fields } = input;
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.product.findFirst({ where: { tenantId, id: productId }, select: { brandId: true, diets: true, allergens: true } });
      if (!existing) throw ApiError.notFound('Product');
      if (fields.diets || fields.allergens) requireDietsFit(fields.diets ?? existing.diets, fields.allergens ?? existing.allergens);
      if (fields.categoryId) await this.requireCategory(tx, tenantId, existing.brandId, fields.categoryId);
      if (fields.taxRateId) await this.requireTaxRate(tx, tenantId, fields.taxRateId);
      if (modifierGroupIds) {
        await this.requireGroups(tx, tenantId, existing.brandId, modifierGroupIds);
        await tx.productModifierGroup.deleteMany({ where: { tenantId, productId } });
        await this.linkGroups(tx, tenantId, productId, modifierGroupIds);
      }
      if (Object.keys(fields).length > 0) {
        await tx.product.update({ where: { tenantId_id: { tenantId, id: productId } }, data: fields });
      }
      await this.record(tx, auth, 'product.updated', 'product', productId, input);
      return toProductDto(await tx.product.findFirstOrThrow({ where: { tenantId, id: productId }, select: productSelect }));
    });
  }

  // ---------- Option groups (modifier groups) and options (modifiers) ----------

  createModifierGroup(auth: AuthContext, brandId: string, input: CreateModifierGroup): Promise<ModifierGroupDto> {
    const { tenantId } = auth;
    const { modifiers, ...fields } = input;
    return this.prisma.$transaction(async (tx) => {
      await this.requireBrand(tx, tenantId, brandId);
      const group = await tx.modifierGroup.create({ data: { ...fields, tenantId, brandId }, select: { id: true } });
      if (modifiers.length > 0) {
        await tx.modifier.createMany({
          data: modifiers.map(({ allergensConfirmed: _confirmed, ...m }, i) => ({ ...m, tenantId, groupId: group.id, sortOrder: i })),
        });
      }
      await this.record(tx, auth, 'modifier_group.created', 'modifier_group', group.id, input);
      return tx.modifierGroup.findFirstOrThrow({ where: { tenantId, id: group.id }, select: groupSelect });
    });
  }

  updateModifierGroup(auth: AuthContext, groupId: string, input: UpdateModifierGroup): Promise<ModifierGroupDto> {
    const { tenantId } = auth;
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.modifierGroup.findFirst({ where: { tenantId, id: groupId }, select: { minSelect: true, maxSelect: true } });
      if (!existing) throw ApiError.notFound('Option group');
      const min = input.minSelect ?? existing.minSelect;
      const max = input.maxSelect ?? existing.maxSelect;
      if (min > max) {
        throw new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [
          { path: MIN_MAX.path[0], message: MIN_MAX.message },
        ]);
      }
      const group = await tx.modifierGroup.update({ where: { tenantId_id: { tenantId, id: groupId } }, data: input, select: groupSelect });
      await this.record(tx, auth, 'modifier_group.updated', 'modifier_group', groupId, input);
      return group;
    });
  }

  createModifier(auth: AuthContext, groupId: string, { allergensConfirmed: _confirmed, ...input }: CreateModifier): Promise<ModifierDto> {
    const { tenantId } = auth;
    return this.prisma.$transaction(async (tx) => {
      const group = await tx.modifierGroup.findFirst({ where: { tenantId, id: groupId }, select: { id: true } });
      if (!group) throw ApiError.notFound('Option group');
      const last = await tx.modifier.aggregate({ where: { tenantId, groupId }, _max: { sortOrder: true } });
      const sortOrder = input.sortOrder ?? (last._max.sortOrder ?? -1) + 1;
      const modifier = await tx.modifier.create({ data: { ...input, sortOrder, tenantId, groupId }, select: modifierSelect });
      await this.record(tx, auth, 'modifier.created', 'modifier', modifier.id, { ...input, groupId });
      return modifier;
    });
  }

  updateModifier(auth: AuthContext, modifierId: string, { allergensConfirmed: _confirmed, ...input }: UpdateModifier): Promise<ModifierDto> {
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          const modifier = await tx.modifier.update({
            where: { tenantId_id: { tenantId: auth.tenantId, id: modifierId } },
            data: input,
            select: modifierSelect,
          });
          await this.record(tx, auth, 'modifier.updated', 'modifier', modifierId, input);
          return modifier;
        }),
      { notFound: 'Option' },
    );
  }

  // ---------- Checks: every reference must belong to this tenant (and brand) ----------

  private async requireBrand(db: Tx | PrismaService, tenantId: string, brandId: string): Promise<void> {
    const brand = await db.brand.findFirst({ where: { tenantId, id: brandId }, select: { id: true } });
    if (!brand) throw ApiError.notFound('Brand');
  }

  private async requireCategory(tx: Tx, tenantId: string, brandId: string, categoryId: string): Promise<void> {
    const category = await tx.category.findFirst({ where: { tenantId, brandId, id: categoryId }, select: { id: true } });
    if (!category) throw ApiError.notFound('Category');
  }

  private async requireTaxRate(tx: Tx, tenantId: string, taxRateId: string): Promise<void> {
    const rate = await tx.taxRate.findFirst({ where: { tenantId, id: taxRateId, isActive: true }, select: { id: true } });
    if (!rate) throw ApiError.notFound('Tax rate');
  }

  private async requireGroups(tx: Tx, tenantId: string, brandId: string, groupIds: string[]): Promise<void> {
    if (groupIds.length === 0) return;
    const found = await tx.modifierGroup.count({ where: { tenantId, brandId, id: { in: groupIds } } });
    if (found !== groupIds.length) throw ApiError.notFound('Option group');
  }

  private async linkGroups(tx: Tx, tenantId: string, productId: string, groupIds: string[]): Promise<void> {
    if (groupIds.length === 0) return;
    await tx.productModifierGroup.createMany({ data: groupIds.map((groupId, i) => ({ tenantId, productId, groupId, sortOrder: i })) });
  }

  private record(tx: Tx, auth: AuthContext, action: string, entityType: string, entityId: string, changes: object) {
    return this.audit.record(
      { tenantId: auth.tenantId, actorUserId: auth.userId, action, entityType, entityId, changes: changes as Prisma.InputJsonObject },
      tx,
    );
  }
}
