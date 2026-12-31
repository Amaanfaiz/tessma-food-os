import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { MarketingTimer } from './marketing/marketing.timer.js';
import { PaymentsTimer } from './payments/payments.timer.js';
import { configureApp, configureDocs } from './setup.js';

// One .env at the repository root (see .env.example); real environments set variables directly.
const rootEnv = new URL('../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true }); // Stripe signs the exact bytes
  configureApp(app);
  configureDocs(app);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 4000);
  app.get(MarketingTimer).start();
  app.get(PaymentsTimer).start();
}
await bootstrap();
