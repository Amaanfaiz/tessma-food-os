import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

// CollectionModule has the app's one Clock; a second one would let the two disagree.
@Module({ imports: [CollectionModule], controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
