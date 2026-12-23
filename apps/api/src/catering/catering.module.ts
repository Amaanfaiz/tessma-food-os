import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { CateringMenuService } from './catering-menu.service.js';
import { CateringController, CateringEnquiryController, CateringMenuController, CateringQuoteController } from './catering.controller.js';
import { CateringService } from './catering.service.js';
import { QuotesService } from './quotes.service.js';

@Module({
  imports: [CollectionModule],
  controllers: [CateringEnquiryController, CateringQuoteController, CateringMenuController, CateringController],
  providers: [CateringService, CateringMenuService, QuotesService],
})
export class CateringModule {}
