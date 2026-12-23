import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({ imports: [CollectionModule, PaymentsModule], controllers: [OrdersController], providers: [OrdersService] })
export class OrdersModule {}
