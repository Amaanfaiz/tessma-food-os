import { Module } from '@nestjs/common';
import { AttentionModule } from './attention/attention.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CateringModule } from './catering/catering.module.js';
import { CheckoutModule } from './checkout/checkout.module.js';
import { CollectionModule } from './collection/collection.module.js';
import { CustomerListModule } from './customer-list/customer-list.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { HealthController } from './health/health.controller.js';
import { DeliveryModule } from './delivery/delivery.module.js';
import { DiscountsModule } from './discounts/discounts.module.js';
import { FeedbackModule } from './feedback/feedback.module.js';
import { LoyaltyModule } from './loyalty/loyalty.module.js';
import { MarketingModule } from './marketing/marketing.module.js';
import { MenuModule } from './menu/menu.module.js';
import { MessagesModule } from './messages/messages.module.js';
import { OrganisationModule } from './organisation/organisation.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { StaffModule } from './staff/staff.module.js';
import { StationsModule } from './stations/stations.module.js';
import { StorefrontModule } from './storefront/storefront.module.js';
import { TablesModule } from './tables/tables.module.js';
import { TillModule } from './till/till.module.js';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    AttentionModule,
    MessagesModule,
    AuthModule,
    OrganisationModule,
    StaffModule,
    MenuModule,
    StorefrontModule,
    CollectionModule,
    DeliveryModule,
    StationsModule,
    CustomersModule,
    CustomerListModule,
    LoyaltyModule,
    MarketingModule,
    CheckoutModule,
    OrdersModule,
    TillModule,
    TablesModule,
    ReportsModule,
    CateringModule,
    DiscountsModule,
    FeedbackModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
