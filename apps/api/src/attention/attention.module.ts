import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { MenuModule } from '../menu/menu.module.js';
import { AttentionController } from './attention.controller.js';
import { AttentionService } from './attention.service.js';

@Module({ imports: [CollectionModule, MenuModule], controllers: [AttentionController], providers: [AttentionService] })
export class AttentionModule {}
