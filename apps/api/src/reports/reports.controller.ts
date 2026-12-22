import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles, TenantId } from '../auth/decorators.js';
import { salesReportSchema, type SalesReport, type SalesReportQuery } from './reports.schemas.js';
import { ReportsService } from './reports.service.js';

/** How the business is doing. Admins only. */
@ApiTags('reports')
@ApiBearerAuth()
@Roles('admin')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('sales')
  async sales(@TenantId() tenantId: string, @Query({ schema: salesReportSchema }) query: SalesReportQuery): Promise<{ data: SalesReport }> {
    return { data: await this.reports.sales(tenantId, query) };
  }
}
