import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles } from '../auth/decorators.js';
import { salesReportSchema, type SalesReport, type SalesReportQuery } from './reports.schemas.js';
import { ReportsService } from './reports.service.js';

/** How the business is doing. Managers see their own kitchens, admins all of them, and brand managers what their brand sold in their kitchen. */
@ApiTags('reports')
@ApiBearerAuth()
@Roles('admin', 'manager', 'brand_manager')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('sales')
  async sales(@CurrentAuth() auth: AuthContext, @Query({ schema: salesReportSchema }) query: SalesReportQuery): Promise<{ data: SalesReport }> {
    return { data: await this.reports.sales(auth, query) };
  }
}
