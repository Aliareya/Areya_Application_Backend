
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { InventoryService } from './inventory.service';
import { InventoryController } from './inventory.controller';

import { Inventory } from './entities/inventory.entity';
import { InventoryTransaction } from './entities/inventory-transaction.entity';

import { Warehouse } from '../warehouses/entities/warehouse.entity';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { Unit } from '../units/entities/unit.entity';

import { AccessControlModule } from '../../common/access-control/access-control.module';
import { WarehouseInventoryController } from './warehouse-inventory.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Inventory,
      InventoryTransaction,
      Warehouse,
      Product,
      ProductVariant,
      Unit,
    ]),
    AccessControlModule,
  ],
  controllers: [InventoryController , WarehouseInventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
