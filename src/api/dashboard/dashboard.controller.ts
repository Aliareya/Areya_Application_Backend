import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

import { DashboardService } from './dashboard.service';
import { SystemRole } from '../users/entities/user.entity';

import { Permissions } from '../../common/decorator/permissions.decorator';
import { Roles } from '../../common/decorator/roles.decorator';

import { DashboardQueryDto } from './dto/dashboard-query.dto';
import { DataSource } from 'typeorm';
import { AccessControlService } from '../../common/access-control/access-control.service';

@Controller('shops/:shopId/dashboard')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,

  ) {}

  @Get()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('dashboard.read')
  async getDashboard(
    @Req() req,
    @Param('shopId') shopId: string,
    @Query() query: DashboardQueryDto,
  ) {
    return this.dashboardService.getDashboard(req.user.id, shopId, query);
  }
}
