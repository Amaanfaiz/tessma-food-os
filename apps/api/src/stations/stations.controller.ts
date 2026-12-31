import { Body, Controller, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import {
  createStationSchema,
  setRoutesSchema,
  updateStationSchema,
  type CreateStation,
  type SetRoutes,
  type StationDto,
  type StationSetup,
  type UpdateStation,
} from './stations.schemas.js';
import { StationsService } from './stations.service.js';

@ApiTags('stations')
@ApiBearerAuth()
@Controller()
export class StationsController {
  constructor(private readonly stations: StationsService) {}

  @Get('locations/:locationId/stations')
  async getSetup(@TenantId() tenantId: string, @Param('locationId', { schema: uuid }) locationId: string): Promise<{ data: StationSetup }> {
    return { data: await this.stations.getSetup(tenantId, locationId) };
  }

  @Roles('admin', 'manager')
  @Post('locations/:locationId/stations')
  async create(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: createStationSchema }) body: CreateStation,
  ): Promise<{ data: StationDto }> {
    return { data: await this.stations.create(auth, locationId, body) };
  }

  @Roles('admin', 'manager')
  @Patch('stations/:stationId')
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param('stationId', { schema: uuid }) stationId: string,
    @Body({ schema: updateStationSchema }) body: UpdateStation,
  ): Promise<{ data: StationDto }> {
    return { data: await this.stations.update(auth, stationId, body) };
  }

  /** Replaces which station cooks each category. */
  @Roles('admin', 'manager')
  @Put('locations/:locationId/station-routes')
  async setRoutes(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: setRoutesSchema }) body: SetRoutes,
  ): Promise<{ data: StationSetup }> {
    return { data: await this.stations.setRoutes(auth, locationId, body) };
  }
}
