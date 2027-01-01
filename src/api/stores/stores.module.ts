import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Store } from './entities/store.entity';
import { StoresService } from './stores.service';
import { StoresController } from './stores.controller';
import { CloudinaryModule } from '../../cloudinary/cloudinary.module';
import { OwnerGuard } from '../../common/guards/owner.guard';

@Module({
  imports: [TypeOrmModule.forFeature([Store]), CloudinaryModule],
  controllers: [StoresController],
  providers: [StoresService,OwnerGuard],
  exports: [StoresService],
})
export class StoresModule {}
