import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { AttentionController } from './attention.controller.js';
import { AttentionService } from './attention.service.js';

@Module({ imports: [CollectionModule], controllers: [AttentionController], providers: [AttentionService] })
export class AttentionModule {}
