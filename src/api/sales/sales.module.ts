import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

import { Sale } from './entities/sale.entity';
import { SaleItem } from './entities/sale-item.entity';
import { SalePayment } from './entities/sale-payment.entity';

import { CustomersModule } from '../customers/customers.module';
import { InventoryModule } from '../inventory/inventory.module';

import { AccessControlModule } from '../../common/access-control/access-control.module';
import { SaleRefund } from './entities/sale-refund.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Sale, SaleItem, SalePayment,SaleRefund]),
    CustomersModule,
    InventoryModule,
    AccessControlModule,
  ],

  controllers: [SalesController],

  providers: [SalesService],

  exports: [SalesService],
})
export class SalesModule {}
