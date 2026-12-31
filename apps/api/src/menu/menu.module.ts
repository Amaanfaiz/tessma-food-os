import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { KitchenDishesController, PriceRequestsController } from './kitchen-dishes.controller.js';
import { KitchenDishesService } from './kitchen-dishes.service.js';
import { MenuController } from './menu.controller.js';
import { MenuService } from './menu.service.js';

// CollectionModule has the app's one Clock; a second one would let the two disagree.
@Module({
  imports: [CollectionModule],
  controllers: [MenuController, KitchenDishesController, PriceRequestsController],
  providers: [MenuService, KitchenDishesService],
  exports: [KitchenDishesService],
})
export class MenuModule {}
