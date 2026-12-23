import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { CustomerFeedbackController, FeedbackController } from './feedback.controller.js';
import { FeedbackService } from './feedback.service.js';

@Module({ imports: [CollectionModule], controllers: [CustomerFeedbackController, FeedbackController], providers: [FeedbackService] })
export class FeedbackModule {}
