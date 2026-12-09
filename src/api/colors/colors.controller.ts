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

import { ColorsService } from './colors.service';
import { CreateColorDto } from './dto/create-color.dto';
import { UpdateColorDto } from './dto/update-color.dto';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { SystemRole } from '../users/entities/user.entity';

@Controller('shops/:shopId/colors')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class ColorsController {
  constructor(private readonly colorsService: ColorsService) {}

  @Get()
  findAll(@Req() req, @Param('shopId') shopId: string) {
    const role = req?.user?.systemRole;
    return this.colorsService.findAll(req.user.id,role, shopId);
  }

  @Post()
  create(
    @Req() req,
    @Param('shopId') shopId: string,
    @Body() dto: CreateColorDto,
  ) {
    return this.colorsService.create(req.user.id, shopId, dto);
  }

  @Patch(':id')
  update(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('id') id: string,
    @Body() dto: UpdateColorDto,
  ) {
    return this.colorsService.update(req.user.id, shopId, id, dto);
  }

  @Get(':id')
  findOne(
    @Req() req: Request & { user: { id: string } },
    @Param('shopId') shopId: string,
    @Param('id') colorId: string,
  ) {
    return this.colorsService.findOne(req.user.id, shopId, colorId);
  }

  @Patch(':id/activate')
  activate(
    @Req() req: Request & { user: { id: string } },
    @Param('shopId') shopId: string,
    @Param('id') colorId: string,
  ) {
    return this.colorsService.activate(req.user.id, shopId, colorId);
  }

  @Patch(':id/deactivate')
  deactivate(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('id') id: string,
  ) {
    return this.colorsService.deactivate(req.user.id, shopId, id);
  }
}
