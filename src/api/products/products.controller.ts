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
} from '@nestjs/common';

import { ProductsService } from './products.service';

import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

import { Roles } from '../../common/decorator/roles.decorator';
import { Permissions } from '../../common/decorator/permissions.decorator';

import { SystemRole } from '../users/entities/user.entity';
import { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';
import { CreateFabricVariantDto } from './dto/create-fabric-variant.dto';
import { CreateProductVariantDto } from './dto/create-product-variant.dto';
import { ProductType } from './enums/product-type.enum';

@Controller('shops/:shopId/products')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.create')
  create(
    @Body() dto: CreateProductDto,
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
  ) {
    return this.productsService.create(req.user.id, shopId, dto);
  }

  @Get()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.read')
  findAll(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Query('productType') productType?: ProductType,
  ) {
    return this.productsService.findAll(
      req.user.id,
      shopId,
      req.user.systemRole,
      productType,
    );
  }

  @Get(':productId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.read')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('productId') productId: string,
  ) {
    return this.productsService.findOne(
      req.user.id,
      req.user.systemRole,
      shopId,
      productId,
    );
  }

  // // ویرایش محصول
  @Patch(':productId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.update')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('productId') productId: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(req.user.id, shopId, productId, dto);
  }

  @Patch(':productId/activate')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.update')
  activate(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('productId') productId: string,
  ) {
    return this.productsService.activate(req.user.id, shopId, productId);
  }

  @Patch(':productId/deactivate')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.update')
  deactivate(
    @Req() req,
    @Param('shopId') shopId: string,
    @Param('productId') productId: string,
  ) {
    return this.productsService.deactivate(req.user.id, shopId, productId);
  }

  // ایجاد مشخصات پارچه برای محصول
  @Post(':productId/fabric-variants')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.update')
  createFabricVariant(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('productId') productId: string,
    @Body() dto: CreateFabricVariantDto,
  ) {
    return this.productsService.createFabricVariant(
      req.user.id,
      shopId,
      productId,
      dto,
    );
  }

  @Post(':productId/clothing-variants')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.update')
  createClothingVariants(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('productId') productId: string,
    @Body() dto: CreateProductVariantDto,
  ) {
    return this.productsService.createClothingVariants(
      req.user.id,
      shopId,
      productId,
      dto,
    );
  }

  @Get(':productId/variants')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.read')
  findAllVariants(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('productId') productId: string,
  ) {
    return this.productsService.findAllVariants(req.user.id, shopId, productId);
  }

  @Delete(':productId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('products.delete')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('productId') productId: string,
  ) {
    return this.productsService.remove(req.user.id, shopId, productId);
  }
}
