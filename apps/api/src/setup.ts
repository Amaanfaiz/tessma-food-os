import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ErrorFilter } from './common/error.filter.js';
import { validationPipe } from './common/validation.js';

/**
 * Everything that makes the API behave the same in production, development and e2e tests.
 * Conventions: docs/architecture/api-conventions.md.
 */
export function configureApp(app: INestApplication): void {
  // Business endpoints live under /v1; /health stays unversioned for hosting checks.
  app.setGlobalPrefix('v1', { exclude: ['health'] });
  app.useGlobalPipes(validationPipe());
  app.useGlobalFilters(new ErrorFilter());
  // The web app runs on another origin in development, so allow it explicitly (never "*").
  app.enableCors({ origin: (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',') });
}

/** OpenAPI docs at /docs (JSON at /docs-json). */
export function configureDocs(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Tessma Food OS API')
    .setDescription('Phase 1 prototype. Synthetic data only.')
    .setVersion('1')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
}
