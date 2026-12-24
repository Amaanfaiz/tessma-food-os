import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth } from '../auth/decorators.js';
import type { AttentionGroup } from './attention.schemas.js';
import { AttentionService } from './attention.service.js';

/** The front page's "Needs attention". Everyone gets what they can do something about. */
@ApiTags('attention')
@ApiBearerAuth()
@Controller('attention')
export class AttentionController {
  constructor(private readonly attention: AttentionService) {}

  @Get()
  async list(@CurrentAuth() auth: AuthContext): Promise<{ data: AttentionGroup[] }> {
    return { data: await this.attention.list(auth) };
  }
}
