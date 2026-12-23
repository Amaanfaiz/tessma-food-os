import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles, TenantId } from '../auth/decorators.js';
import { AuditLogService } from './audit-log.service.js';
import { listAuditSchema, type AuditPage, type ListAudit } from './audit.schemas.js';

/** Who changed what, for admins. Reading only: there is no way to change or remove an entry (ADR 0014). */
@ApiTags('audit')
@ApiBearerAuth()
@Roles('admin')
@Controller('audit-events')
export class AuditController {
  constructor(private readonly log: AuditLogService) {}

  @Get()
  async list(@TenantId() tenantId: string, @Query({ schema: listAuditSchema }) query: ListAudit): Promise<{ data: AuditPage }> {
    return { data: await this.log.list(tenantId, query) };
  }
}
