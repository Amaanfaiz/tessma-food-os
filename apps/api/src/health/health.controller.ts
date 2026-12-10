import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators.js';

export interface Health {
  status: 'ok';
  service: 'tessma-food-os-api';
  time: string;
}

/** Liveness check used by the web app, CI and (later) hosting. No data, no auth. */
@Public()
@Controller('health')
export class HealthController {
  @Get()
  check(): Health {
    return { status: 'ok', service: 'tessma-food-os-api', time: new Date().toISOString() };
  }
}
