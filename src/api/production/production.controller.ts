
import {
  Controller,
  Post,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';

import { ProductionService } from './production.service';
import { CreateProductionDeliveryDto } from './dto/create-production-delivery.dto';

import { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorator/roles.decorator';
import { SystemRole } from '../users/entities/user.entity';
import { Permissions } from '../../common/decorator/permissions.decorator';

@Controller('shops/:shopId/production-deliveries')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
  PermissionsGuard,
)
export class ProductionController {
  constructor(
    private readonly productionService: ProductionService,
  ) {}

  // =========================================
  // ثبت تحویل تولید
  // =========================================

  @Post()
  @Roles(
    SystemRole.OWNER,
    SystemRole.EMPLOYEE,
  )
  @Permissions('production.create')
  create(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Body() dto: CreateProductionDeliveryDto,
  ) {
    return this.productionService.create(
      req.user.id,
      shopId,
      dto,
    );
  }
}
