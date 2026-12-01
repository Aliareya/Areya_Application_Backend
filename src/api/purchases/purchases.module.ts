import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { PurchasesService } from './purchases.service';
import { PurchasesController } from './purchases.controller';

import { Purchase } from './entities/purchase.entity';
import { PurchaseItem } from './entities/purchase-item.entity';
import { PurchasePayment } from './entities/purchase-payment.entity';

import { InventoryModule } from '../inventory/inventory.module';
import { AccessControlModule } from '../../common/access-control/access-control.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Purchase, PurchaseItem, PurchasePayment]),
    InventoryModule,
    AccessControlModule,
  ],
  controllers: [PurchasesController],
  providers: [PurchasesService],
  exports: [PurchasesService],
})
export class PurchasesModule {}
