import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';

import { InventoryService } from './inventory.service';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

import { Roles } from '../../common/decorator/roles.decorator';
import { Permissions } from '../../common/decorator/permissions.decorator';

import { SystemRole } from '../users/entities/user.entity';

@Controller('shops/:shopId/inventory-transactions')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  // دریافت تمام تراکنش‌های موجودی دکان
  // دریافت تمام تراکنش‌های موجودی دکان
  @Get()
  // @Permissions('inventory.transaction.read')
  getTransactions(
    @Req() req,
    @Param('shopId') shopId: string,
    @Query('warehouseId') warehouseId?: string,
  ) {
    return this.inventoryService.getTransactions(
      req.user.id,
      shopId,
      warehouseId,
    );
  }

  // دریافت جزئیات یک تراکنش
  @Get(':transactionId')
  // @Permissions('inventory.transaction.readOne')
  getTransaction(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('transactionId') transactionId: string,
  ) {
    return this.inventoryService.getTransaction(
      req.user.id,
      shopId,
      transactionId,
    );
  }
}
