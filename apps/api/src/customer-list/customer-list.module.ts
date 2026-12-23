import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { LoyaltyModule } from '../loyalty/loyalty.module.js';
import { CustomerListController } from './customer-list.controller.js';
import { CustomerListService } from './customer-list.service.js';

@Module({ imports: [CollectionModule, LoyaltyModule], controllers: [CustomerListController], providers: [CustomerListService] })
export class CustomerListModule {}
