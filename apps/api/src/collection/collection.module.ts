import { Module } from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { CollectionController } from './collection.controller.js';
import { CollectionService } from './collection.service.js';

@Module({ controllers: [CollectionController], providers: [CollectionService, Clock], exports: [CollectionService, Clock] })
export class CollectionModule {}
