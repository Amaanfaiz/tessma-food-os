import { Module } from '@nestjs/common';
import { BasketService } from './basket.service.js';
import { StorefrontController } from './storefront.controller.js';
import { StorefrontService } from './storefront.service.js';

@Module({ controllers: [StorefrontController], providers: [StorefrontService, BasketService], exports: [BasketService] })
export class StorefrontModule {}
