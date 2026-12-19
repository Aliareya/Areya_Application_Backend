import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
  BadRequestException,
  Delete,
} from '@nestjs/common';

import { SalesService } from './sales.service';

import { CreateSaleDto } from './dto/create-sale.dto';
import { UpdateSaleDto } from './dto/update-sale.dto';

import { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

import { Roles } from '../../common/decorator/roles.decorator';
import { SystemRole } from '../users/entities/user.entity';

import { SaleStatus } from './enums/sale-status.enum';
import { UpdateSalePaymentDto } from './dto/update-sale-payment.dto';
import { CreateSalePaymentDto } from './dto/create-sale-payment.dto';
import { UpdateSaleRefundDto } from './dto/update-sale-refund.dto';
import { CreateSaleRefundDto } from './dto/create-sale-refund.dto';

@Controller('shops/:shopId/sales')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  // Create sale
  @Post()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  create(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Body() dto: CreateSaleDto,
  ) {
    return this.salesService.create(req.user.id, shopId, dto);
  }

  // Get all sales
  @Get()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  findAll(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,

    @Query('page', new DefaultValuePipe(1), ParseIntPipe)
    page: number,

    @Query('limit', new DefaultValuePipe(10), ParseIntPipe)
    limit: number,

    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    let statusFilter: SaleStatus | undefined;

    if (status !== undefined) {
      if (!Object.values(SaleStatus).includes(status as SaleStatus)) {
        throw new BadRequestException('وضعیت فروش معتبر نیست.');
      }

      statusFilter = status as SaleStatus;
    }

    return this.salesService.findAll(
      req.user.id,
      shopId,
      page,
      limit,
      search,
      statusFilter,
    );
  }

  // Get one sale
  @Get(':saleId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
  ) {
    return this.salesService.findOne(req.user.id, shopId, saleId);
  }

  // Update sale
  @Patch(':saleId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  update(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
    @Body() dto: UpdateSaleDto,
  ) {
    return this.salesService.update(req.user.id, shopId, saleId, dto);
  }

  // Cancel sale
  @Patch(':saleId/cancel')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  cancel(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
  ) {
    return this.salesService.cancel(req.user.id, shopId, saleId);
  }

  // ثبت پرداخت جدید
  @Post(':saleId/payments')
  createPayment(
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
    @Body() dto: CreateSalePaymentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.salesService.createPayment(req.user.id, shopId, saleId, dto);
  }

  // ویرایش پرداخت
  @Patch(':saleId/payments/:paymentId')
  updatePayment(
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
    @Param('paymentId') paymentId: string,
    @Body() dto: UpdateSalePaymentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.salesService.updatePayment(
      req.user.id,
      shopId,
      saleId,
      paymentId,
      dto,
    );
  }

  // حذف پرداخت
  @Delete(':saleId/payments/:paymentId')
  deletePayment(
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
    @Param('paymentId') paymentId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.salesService.deletePayment(
      req.user.id,
      shopId,
      saleId,
      paymentId,
    );
  }

  // ==========================================
  // فهرست بازپرداخت‌های فروش
  // GET /shops/:shopId/sales/:saleId/refunds
  // ==========================================

  @Get(':saleId/refunds')
  findRefunds(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
  ) {
    return this.salesService.findRefunds(req.user.id, shopId, saleId);
  }

  // ==========================================
  // ثبت بازپرداخت
  // POST /shops/:shopId/sales/:saleId/refunds
  // ==========================================

  @Post(':saleId/refunds')
  createRefund(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
    @Body() dto: CreateSaleRefundDto,
  ) {
    return this.salesService.createRefund(req.user.id, shopId, saleId, dto);
  }

  // ==========================================
  // ویرایش بازپرداخت
  // PATCH /shops/:shopId/sales/:saleId/refunds/:refundId
  // ==========================================

  @Patch(':saleId/refunds/:refundId')
  updateRefund(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
    @Param('refundId') refundId: string,
    @Body() dto: UpdateSaleRefundDto,
  ) {
    return this.salesService.updateRefund(
      req.user.id,
      shopId,
      saleId,
      refundId,
      dto,
    );
  }

  // ==========================================
  // حذف بازپرداخت
  // DELETE /shops/:shopId/sales/:saleId/refunds/:refundId
  // ==========================================

  @Delete(':saleId/refunds/:refundId')
  deleteRefund(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('saleId') saleId: string,
    @Param('refundId') refundId: string,
  ) {
    return this.salesService.deleteRefund(
      req.user.id,
      shopId,
      saleId,
      refundId,
    );
  }
}
