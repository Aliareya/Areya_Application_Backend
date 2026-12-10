import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';

import { InventoryService } from './inventory.service';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

import { Roles } from '../../common/decorator/roles.decorator';
import { Permissions } from '../../common/decorator/permissions.decorator';

import { SystemRole } from '../users/entities/user.entity';

@Controller('shops/:shopId/inventory')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  // دریافت تمام موجودی‌های دکان
  @Get('warehouses/:warehouseId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('inventory.read')
  getAll(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('warehouseId') warehouseId: string,
  ) {
    return this.inventoryService.getAll(req.user.id, shopId, warehouseId);
  }

  // دریافت جزئیات یک موجودی
  @Get(':inventoryId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('inventory.readOne')
  getOne(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('inventoryId') inventoryId: string,
  ) {
    return this.inventoryService.getOne(req.user.id, shopId, inventoryId);
  }

  // تاریخچه تمام تراکنش‌های انبار
  @Get('transactions')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('inventory.transaction.read')
  getTransactions(@Req() req, @Param('shopId') shopId: string) {
    return this.inventoryService.getTransactions(req.user.id, shopId);
  }

  // دریافت جزئیات یک تراکنش
  @Get('transactions/:transactionId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('inventory.transaction.readOne')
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
