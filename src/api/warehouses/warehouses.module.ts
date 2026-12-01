import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { WarehousesService } from './warehouses.service';
import { WarehousesController } from './warehouses.controller';

import { Warehouse } from './entities/warehouse.entity';

import { AccessControlModule } from '../../common/access-control/access-control.module';

@Module({
  imports: [TypeOrmModule.forFeature([Warehouse]), AccessControlModule],
  controllers: [WarehousesController],
  providers: [WarehousesService],
  exports: [WarehousesService],
})
export class WarehousesModule {}
