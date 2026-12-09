
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SizesService } from './sizes.service';
import { SizesController } from './sizes.controller';
import { Size } from './entities/size.entity';
import { AccessControlModule } from '../../common/access-control/access-control.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Size]),
    AccessControlModule,
  ],
  controllers: [SizesController],
  providers: [SizesService],
  exports: [SizesService],
})
export class SizesModule {}
