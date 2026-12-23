import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { DiscountsController } from './discounts.controller.js';
import { DiscountsService } from './discounts.service.js';

@Module({ imports: [CollectionModule], controllers: [DiscountsController], providers: [DiscountsService], exports: [DiscountsService] })
export class DiscountsModule {}
