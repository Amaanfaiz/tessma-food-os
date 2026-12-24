import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { StorefrontModule } from '../storefront/storefront.module.js';
import { TillController } from './till.controller.js';
import { TillService } from './till.service.js';

@Module({ imports: [StorefrontModule, CollectionModule], controllers: [TillController], providers: [TillService], exports: [TillService] })
export class TillModule {}
