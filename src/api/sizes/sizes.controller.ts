import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Request } from 'express';

import { SizesService } from './sizes.service';
import { CreateSizeDto } from './dto/create-size.dto';
import { UpdateSizeDto } from './dto/update-size.dto';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@Controller('shops/:shopId/sizes')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class SizesController {
  constructor(private readonly sizesService: SizesService) {}

  @Get()
  findAll(
    @Req() req: Request & { user: { id: string } },
    @Param('shopId') shopId: string,
  ) {
    return this.sizesService.findAll(req.user.id, shopId);
  }

  // دریافت یک سایز
  @Get(':id')
  findOne(
    @Req() req: Request & { user: { id: string } },
    @Param('shopId') shopId: string,
    @Param('id') id: string,
  ) {
    return this.sizesService.findOne(req.user.id, shopId, id);
  }

  @Post()
  create(
    @Req() req: Request & { user: { id: string } },
    @Param('shopId') shopId: string,
    @Body() createSizeDto: CreateSizeDto,
  ) {
    return this.sizesService.create(req.user.id, shopId, createSizeDto);
  }

  @Patch(':id')
  update(
    @Req() req: Request & { user: { id: string } },
    @Param('shopId') shopId: string,
    @Param('id') id: string,
    @Body() updateSizeDto: UpdateSizeDto,
  ) {
    return this.sizesService.update(req.user.id, shopId, id, updateSizeDto);
  }

  @Patch(':id/deactivate')
  deactivate(
    @Req() req: Request & { user: { id: string } },
    @Param('shopId') shopId: string,
    @Param('id') id: string,
  ) {
    return this.sizesService.deactivate(req.user.id, shopId, id);
  }

  @Patch(':id/activate')
activate(
  @Req() req: Request & { user: { id: string } },
  @Param('shopId') shopId: string,
  @Param('id') id: string,
) {
  return this.sizesService.activate(req.user.id, shopId, id);
}
}
