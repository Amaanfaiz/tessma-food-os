import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PaymentProvider } from '../src/payments/payment-provider.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { configureApp } from '../src/setup.js';

/** The real app with production settings (prefix, validation, error filter), on the test DB. */
export async function createTestApp(payments?: PaymentProvider): Promise<{ app: INestApplication<App>; prisma: PrismaService }> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (payments) builder.overrideProvider(PaymentProvider).useValue(payments);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>({ logger: false, rawBody: true });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}
