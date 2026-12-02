
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ProductionService } from './production.service';
import { ProductionController } from './production.controller';

import { ProductionDelivery } from './entities/production-delivery.entity';
import { ProductionDeliveryItem } from './entities/production-delivery-item.entity';
import { ProductionDeliveryMaterial } from './entities/production-delivery-material.entity';

import { InventoryModule } from '../inventory/inventory.module';
import { AccessControlModule } from '../../common/access-control/access-control.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProductionDelivery,
      ProductionDeliveryItem,
      ProductionDeliveryMaterial,
    ]),
    InventoryModule,
    AccessControlModule,
  ],
  controllers: [ProductionController],
  providers: [ProductionService],
  exports: [ProductionService],
})
export class ProductionModule {}
