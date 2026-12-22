import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { CateringController, CateringEnquiryController } from './catering.controller.js';
import { CateringService } from './catering.service.js';

@Module({ imports: [CollectionModule], controllers: [CateringEnquiryController, CateringController], providers: [CateringService] })
export class CateringModule {}
