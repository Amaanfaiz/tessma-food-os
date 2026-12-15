import { Module } from '@nestjs/common';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CheckoutModule } from './checkout/checkout.module.js';
import { CollectionModule } from './collection/collection.module.js';
import { HealthController } from './health/health.controller.js';
import { MenuModule } from './menu/menu.module.js';
import { OrganisationModule } from './organisation/organisation.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { StorefrontModule } from './storefront/storefront.module.js';

@Module({
  imports: [PrismaModule, AuditModule, AuthModule, OrganisationModule, MenuModule, StorefrontModule, CollectionModule, CheckoutModule],
  controllers: [HealthController],
})
export class AppModule {}
