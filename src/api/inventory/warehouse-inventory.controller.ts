import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
  BadRequestException,
} from '@nestjs/common';

import { InventoryService } from './inventory.service';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

import { Roles } from '../../common/decorator/roles.decorator';
import { Permissions } from '../../common/decorator/permissions.decorator';
import { SystemRole } from '../users/entities/user.entity';
import { InventoryHistoryQueryDto } from './dto/inventory-history-query.dto';

@Controller('shops/:shopId/warehouses/:warehouseId/inventory')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class WarehouseInventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('inventory.read')
  getWarehouseInventory(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('warehouseId') warehouseId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe)
    page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe)
    limit: number,
  ) {
    if (page < 1) {
      throw new BadRequestException('شماره صفحه باید حداقل ۱ باشد.');
    }

    if (limit < 1 || limit > 100) {
      throw new BadRequestException(
        'تعداد موارد در هر صفحه باید بین ۱ تا ۱۰۰ باشد.',
      );
    }

    return this.inventoryService.getAll(
      req.user.id,
      shopId,
      warehouseId,
      page,
      limit,
    );
  }

  @Get(':productId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('inventory.read')
  getProductInventory(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('warehouseId') warehouseId: string,
    @Param('productId') productId: string,
  ) {
    return this.inventoryService.getProductInventory(
      req.user.id,
      shopId,
      warehouseId,
      productId,
    );
  }

  // =========================================
  // تاریخچه ورود و خروج یک محصول در انبار
  // =========================================

  @Get(':productId/history')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('inventory.read')
  getProductHistory(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('warehouseId') warehouseId: string,
    @Param('productId') productId: string,
    @Query() query: InventoryHistoryQueryDto,
  ) {
    return this.inventoryService.getProductHistory(
      req.user.id,
      shopId,
      warehouseId,
      productId,
      query,
    );
  }
}
