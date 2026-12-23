import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { CustomersModule } from '../customers/customers.module.js';
import { LoyaltyController, RewardsController } from './loyalty.controller.js';
import { LoyaltyService } from './loyalty.service.js';

@Module({ imports: [CollectionModule, CustomersModule], controllers: [LoyaltyController, RewardsController], providers: [LoyaltyService], exports: [LoyaltyService] })
export class LoyaltyModule {}
