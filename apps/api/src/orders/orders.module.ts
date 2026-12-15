import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({ imports: [CollectionModule], controllers: [OrdersController], providers: [OrdersService] })
export class OrdersModule {}
