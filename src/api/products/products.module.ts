
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';

import { Product } from './entities/product.entity';
import { ProductVariant } from './entities/product-variant.entity';

import { Category } from '../categories/entities/category.entity';
import { Color } from '../colors/entities/color.entity';
import { Size } from '../sizes/entities/size.entity';
import { Unit } from '../units/entities/unit.entity';

import { UnitsModule } from '../units/units.module';
import { AccessControlModule } from '../../common/access-control/access-control.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Product,
      ProductVariant,
      Category,
      Color,
      Size,
      Unit,
    ]),
    UnitsModule,
    AccessControlModule,
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
