import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module.js';
import { CustomerMessagesController, StaffMessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';

@Module({ imports: [CollectionModule], controllers: [CustomerMessagesController, StaffMessagesController], providers: [MessagesService] })
export class MessagesModule {}
