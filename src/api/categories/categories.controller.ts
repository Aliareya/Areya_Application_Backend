import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  Query,
  ParseEnumPipe,
} from '@nestjs/common';

import { CategoriesService } from './categories.service';

import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

import { Roles } from '../../common/decorator/roles.decorator';
import { Permissions } from '../../common/decorator/permissions.decorator';

import { SystemRole } from '../users/entities/user.entity';
import { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';
import { ProductType } from '../products/enums/product-type.enum';

@Controller('shops/:shopId/categories')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  // ایجاد دسته‌بندی
  @Post()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('categories.create')
  create(
    @Body() dto: CreateCategoryDto,
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
  ) {
    return this.categoriesService.create(req.user.id, shopId, dto);
  }

  // نمایش تمام دسته‌بندی‌ها
  @Get()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('categories.read')
  findAll(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Query('productType', new ParseEnumPipe(ProductType, { optional: true }))
    productType?: ProductType,
  ) {
    return this.categoriesService.findAll(req.user.id, shopId, productType);
  }

  // نمایش یک دسته‌بندی
  @Get(':categoryId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('categories.read')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('categoryId') categoryId: string,
  ) {
    return this.categoriesService.findOne(req.user.id, shopId, categoryId);
  }

  // ویرایش دسته‌بندی
  @Patch(':categoryId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('categories.update')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('categoryId') categoryId: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categoriesService.update(req.user.id, shopId, categoryId, dto);
  }

  // حذف دسته‌بندی
  @Delete(':categoryId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('categories.delete')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('categoryId') categoryId: string,
  ) {
    return this.categoriesService.remove(req.user.id, shopId, categoryId);
  }

  // فعال‌سازی مجدد دسته‌بندی
  @Patch(':categoryId/activate')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('categories.update')
  activate(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('categoryId') categoryId: string,
  ) {
    return this.categoriesService.activate(req.user.id, shopId, categoryId);
  }
}
