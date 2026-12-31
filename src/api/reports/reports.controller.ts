import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';

import { ReportsService } from './reports.service';

import { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

import { Roles } from '../../common/decorator/roles.decorator';
import { SystemRole } from '../users/entities/user.entity';
import { InventoryReportQueryDto } from './dto/inventory-report-query.dto';

@Controller('shops/:shopId/reports')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  // ==========================================
  // گزارش فروش
  // ==========================================

  @Get('sales')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  getSalesReport(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    this.validateReportDates(startDate, endDate);

    return this.reportsService.getSalesReport(
      req.user.id,
      shopId,
      startDate,
      endDate,
    );
  }

  // ==========================================
  // گزارش خرید
  // ==========================================

  @Get('purchases')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  getPurchasesReport(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    this.validateReportDates(startDate, endDate);

    return this.reportsService.getPurchasesReport(
      req.user.id,
      shopId,
      startDate,
      endDate,
    );
  }

  // ==========================================
  // اعتبارسنجی تاریخ گزارش
  // ==========================================

  private validateReportDates(startDate?: string, endDate?: string) {
    if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      throw new BadRequestException('تاریخ شروع معتبر نیست.');
    }

    if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      throw new BadRequestException('تاریخ پایان معتبر نیست.');
    }

    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException(
        'تاریخ شروع نباید بعد از تاریخ پایان باشد.',
      );
    }
  }

  // ==========================================
  // گزارش انبار
  // ==========================================

  @Get('inventory')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  getInventoryReport(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Query() query: InventoryReportQueryDto,
  ) {
    this.validateReportDates(query.startDate, query.endDate);

    return this.reportsService.getInventoryReport(req.user.id, shopId, query);
  }
}
