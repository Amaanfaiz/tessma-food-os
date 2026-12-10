import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';
import { OrganisationModule } from './organisation/organisation.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [PrismaModule, OrganisationModule],
  controllers: [HealthController],
})
export class AppModule {}
