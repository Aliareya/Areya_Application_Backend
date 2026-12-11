import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';

import { PurchasesService } from './purchases.service';

import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { UpdatePurchaseDto } from './dto/update-purchase.dto';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorator/roles.decorator';
import { SystemRole } from '../users/entities/user.entity';
import { Permissions } from '../../common/decorator/permissions.decorator';
import { CreatePurchasePaymentDto } from './dto/create-purchase-payment.dto';
import { UpdatePurchasePaymentDto } from './dto/update-purchase-payment.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Controller('shops/:shopId/purchases')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  // ایجاد خرید
  @Post()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.create')
  create(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Body() dto: CreatePurchaseDto,
  ) {
    return this.purchasesService.create(req.user.id, shopId, dto);
  }

  // مشاهده تمام خریدها
  @Get()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.read')
  findAll(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Query() paginationDto: PaginationDto,
  ) {
    return this.purchasesService.findAll(req.user.id, shopId, paginationDto);
  }

  // مشاهده پرداخت‌های یک خرید
  @Get(':purchaseId/payments')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.read')
  getPayments(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Param('purchaseId') purchaseId: string,
  ) {
    return this.purchasesService.getPayments(req.user.id, shopId, purchaseId);
  }

  // ثبت پرداخت جدید
  @Post(':purchaseId/payments')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.payments.create')
  addPayment(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Param('purchaseId') purchaseId: string,
    @Body() dto: CreatePurchasePaymentDto,
  ) {
    return this.purchasesService.addPayment(
      req.user.id,
      shopId,
      purchaseId,
      dto,
    );
  }

  // تکمیل خرید و افزایش موجودی
  @Post(':purchaseId/complete')
  @HttpCode(HttpStatus.OK)
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.complete')
  complete(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Param('purchaseId') purchaseId: string,
  ) {
    return this.purchasesService.complete(req.user.id, shopId, purchaseId);
  }

  // لغو خرید
  @Post(':purchaseId/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.cancel')
  cancel(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Param('purchaseId') purchaseId: string,
  ) {
    return this.purchasesService.cancel(req.user.id, shopId, purchaseId);
  }

  // مشاهده جزئیات خرید
  @Get(':purchaseId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.read')
  findOne(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Param('purchaseId') purchaseId: string,
  ) {
    return this.purchasesService.findOne(req.user.id, shopId, purchaseId);
  }

  // ویرایش خرید
  @Patch(':purchaseId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.update')
  update(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Param('purchaseId') purchaseId: string,
    @Body() dto: UpdatePurchaseDto,
  ) {
    return this.purchasesService.update(req.user.id, shopId, purchaseId, dto);
  }

  // حذف خرید
  @Delete(':purchaseId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.delete')
  remove(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Param('purchaseId') purchaseId: string,
  ) {
    return this.purchasesService.remove(req.user.id, shopId, purchaseId);
  }

  @Patch(':purchaseId/payments/:paymentId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('purchases.payments.update')
  updatePayment(
    @Req() req: any,
    @Param('shopId') shopId: string,
    @Param('purchaseId') purchaseId: string,
    @Param('paymentId') paymentId: string,
    @Body() updatePaymentDto: UpdatePurchasePaymentDto,
  ) {
    return this.purchasesService.updatePayment(
      req.user.id,
      shopId,
      purchaseId,
      paymentId,
      updatePaymentDto,
    );
  }
}
