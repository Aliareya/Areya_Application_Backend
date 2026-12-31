import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

// Sales
import { Sale } from '../sales/entities/sale.entity';
import { SaleItem } from '../sales/entities/sale-item.entity';
import { SalePayment } from '../sales/entities/sale-payment.entity';
import { SaleRefund } from '../sales/entities/sale-refund.entity';

// Purchases
import { Purchase } from '../purchases/entities/purchase.entity';
import { PurchasePayment } from '../purchases/entities/purchase-payment.entity';

// Shops
import { Shop } from '../shops/entities/shop.entity';

// Inventory
import { Inventory } from '../inventory/entities/inventory.entity';
import { InventoryTransaction } from '../inventory/entities/inventory-transaction.entity';
import { Warehouse } from '../warehouses/entities/warehouse.entity';

import { AccessControlModule } from '../../common/access-control/access-control.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      // Sales
      Sale,
      SaleItem,
      SalePayment,
      SaleRefund,

      // Purchases
      Purchase,
      PurchasePayment,

      // Shops
      Shop,

      // Inventory
      Inventory,
      InventoryTransaction,
      Warehouse,
    ]),

    AccessControlModule,
  ],

  controllers: [ReportsController],

  providers: [ReportsService],
})
export class ReportsModule {}
