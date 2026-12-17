import {
  Controller,
  Post,
  Body,
  Param,
  Req,
  UseGuards,
  Get,
  Query,
  Patch,
} from '@nestjs/common';

import { ProductionService } from './production.service';
import { CreateProductionDeliveryDto } from './dto/create-production-delivery.dto';
import { UpdateProductionDeliveryDto } from './dto/update-production-delivery.dto';

import { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

import { Roles } from '../../common/decorator/roles.decorator';
import { Permissions } from '../../common/decorator/permissions.decorator';

import { SystemRole } from '../users/entities/user.entity';

@Controller('shops/:shopId/production-deliveries')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class ProductionController {
  constructor(private readonly productionService: ProductionService) {}

  // =========================================
  // ثبت تحویل تولید
  // =========================================

  @Post()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  // @Permissions('production.create')
  create(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Body() dto: CreateProductionDeliveryDto,
  ) {
    return this.productionService.create(req.user.id, shopId, dto);
  }

  // =========================================
  // دریافت فهرست تحویل‌های تولید
  // =========================================

  @Get()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  findAll(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.productionService.findAll(
      req.user.id,
      shopId,
      page === undefined ? 1 : Number(page),
      limit === undefined ? 10 : Number(limit),
    );
  }

  // =========================================
  // دریافت جزئیات یک تحویل تولید
  // =========================================

  @Get(':deliveryId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('deliveryId') deliveryId: string,
  ) {
    return this.productionService.findOne(req.user.id, shopId, deliveryId);
  }

  // =========================================
  // تأیید تحویل تولید
  // =========================================

  @Patch(':deliveryId/approve')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  // @Permissions('production.approve')
  approve(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('deliveryId') deliveryId: string,
  ) {
    return this.productionService.approve(req.user.id, shopId, deliveryId);
  }

  // =========================================
  // ویرایش تحویل تولید
  // =========================================

  @Patch(':deliveryId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  // @Permissions('production.update')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('deliveryId') deliveryId: string,
    @Body() dto: UpdateProductionDeliveryDto,
  ) {
    return this.productionService.update(req.user.id, shopId, deliveryId, dto);
  }
}
