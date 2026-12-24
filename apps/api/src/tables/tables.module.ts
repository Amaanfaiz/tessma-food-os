import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { TillModule } from '../till/till.module.js';
import { TablesController } from './tables.controller.js';
import { TablesService } from './tables.service.js';

@Module({ imports: [TillModule, CollectionModule], controllers: [TablesController], providers: [TablesService] })
export class TablesModule {}
