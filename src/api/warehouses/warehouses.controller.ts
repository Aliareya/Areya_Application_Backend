import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';

import { WarehousesService } from './warehouses.service';

import { CreateWarehouseDto } from './dto/create-warehouse.dto';
import { UpdateWarehouseDto } from './dto/update-warehouse.dto';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorator/roles.decorator';
import { SystemRole } from '../users/entities/user.entity';
import { Permissions } from '../../common/decorator/permissions.decorator';
import { WarehouseType } from './enums/warehouse-type.enum';

@Controller('shops/:shopId/warehouses')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class WarehousesController {
  constructor(private readonly warehousesService: WarehousesService) {}

  // ایجاد انبار
  @Post()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('warehouses.create')
  create(
    @Req() req,
    @Param('shopId') shopId: string,
    @Body() dto: CreateWarehouseDto,
  ) {
    return this.warehousesService.create(req.user.id, shopId, dto);
  }

  @Get()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('warehouses.read')
  getAll(
    @Req() req,
    @Param('shopId') shopId: string,
    @Query('warehouseType') warehouseType?: WarehouseType,
  ) {
    return this.warehousesService.getAll(req.user.id, shopId, warehouseType);
  }

  @Get(':warehouseId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('warehouses.read')
  getOne(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('warehouseId') warehouseId: string,
  ) {
    return this.warehousesService.getOne(req.user.id, shopId, warehouseId);
  }

  // // ویرایش انبار
  @Patch(':warehouseId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('warehouses.update')
  update(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('warehouseId') warehouseId: string,
    @Body() dto: UpdateWarehouseDto,
  ) {
    return this.warehousesService.update(req.user.id, shopId, warehouseId, dto);
  }

  // // فعال‌سازی انبار
  @Patch(':warehouseId/activate')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('warehouses.update')
  activate(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('warehouseId') warehouseId: string,
  ) {
    return this.warehousesService.activate(req.user.id, shopId, warehouseId);
  }

  // // غیرفعال‌سازی انبار
  @Patch(':warehouseId/deactivate')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('warehouses.update')
  deactivate(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('warehouseId') warehouseId: string,
  ) {
    return this.warehousesService.deactivate(req.user.id, shopId, warehouseId);
  }
}
