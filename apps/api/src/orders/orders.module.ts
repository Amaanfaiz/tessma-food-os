import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { DriverController } from './driver.controller.js';
import { DriverService } from './driver.service.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({ imports: [CollectionModule, PaymentsModule], controllers: [OrdersController, DriverController], providers: [OrdersService, DriverService] })
export class OrdersModule {}
