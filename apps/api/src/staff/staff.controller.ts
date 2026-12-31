import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import {
  createStaffSchema,
  updateStaffSchema,
  type CreateStaff,
  type IssuedPassword,
  type StaffAccount,
  type UpdateStaff,
} from './staff.schemas.js';
import { StaffService } from './staff.service.js';

/** Staff accounts: admins all of them, managers the kitchen staff and drivers of their own kitchens. Not for others, as names and emails are personal data. */
@ApiTags('staff')
@ApiBearerAuth()
@Roles('admin', 'manager')
@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  async list(@CurrentAuth() auth: AuthContext): Promise<{ data: StaffAccount[] }> {
    return { data: await this.staff.list(auth) };
  }

  @Get(':staffId')
  async get(@CurrentAuth() auth: AuthContext, @Param('staffId', { schema: uuid }) staffId: string): Promise<{ data: StaffAccount }> {
    return { data: await this.staff.get(auth, staffId) };
  }

  /** Answers with a temporary password, shown only this once. */
  @Post()
  async create(@CurrentAuth() auth: AuthContext, @Body({ schema: createStaffSchema }) body: CreateStaff): Promise<{ data: IssuedPassword }> {
    return { data: await this.staff.create(auth, body) };
  }

  @Put(':staffId')
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param('staffId', { schema: uuid }) staffId: string,
    @Body({ schema: updateStaffSchema }) body: UpdateStaff,
  ): Promise<{ data: StaffAccount }> {
    return { data: await this.staff.update(auth, staffId, body) };
  }

  /** Replaces a forgotten password with a temporary one and signs the person out everywhere. */
  @HttpCode(HttpStatus.OK)
  @Post(':staffId/reset-password')
  async resetPassword(@CurrentAuth() auth: AuthContext, @Param('staffId', { schema: uuid }) staffId: string): Promise<{ data: IssuedPassword }> {
    return { data: await this.staff.resetPassword(auth, staffId) };
  }
}
