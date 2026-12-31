import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { DataSource, EntityManager, In } from 'typeorm';

import { Sale } from './entities/sale.entity';
import { SaleItem } from './entities/sale-item.entity';
import { SalePayment } from './entities/sale-payment.entity';
import { SaleRefund } from './entities/sale-refund.entity';

import { Customer } from '../customers/entities/customer.entity';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { Unit, UnitCategory } from '../units/entities/unit.entity';
import { Warehouse } from '../warehouses/entities/warehouse.entity';

import { ProductType } from '../products/enums/product-type.enum';
import { WarehouseType } from '../warehouses/enums/warehouse-type.enum';

import { SaleStatus } from './enums/sale-status.enum';
import { PaymentMethod } from './enums/payment-method.enum';

import { CreateSaleDto } from './dto/create-sale.dto';
import { UpdateSaleDto } from './dto/update-sale.dto';

import { CreateSalePaymentDto } from './dto/create-sale-payment.dto';
import { UpdateSalePaymentDto } from './dto/update-sale-payment.dto';

import { CreateSaleRefundDto } from './dto/create-sale-refund.dto';
import { UpdateSaleRefundDto } from './dto/update-sale-refund.dto';

import { InventoryService, RemoveStockParams } from '../inventory/inventory.service';

import { AccessControlService } from '../../common/access-control/access-control.service';
import { InventoryReferenceType } from '../inventory/enums/inventory.enum';

@Injectable()
export class SalesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly inventoryService: InventoryService,
    private readonly accessControlService: AccessControlService,
  ) {}

  // ==========================================
  // اعتبارسنجی شناسه‌ها
  // ==========================================

  private validateIds(...ids: string[]): void {
    for (const id of ids) {
      if (!id || !/^[1-9]\d*$/.test(String(id))) {
        throw new BadRequestException('شناسه واردشده معتبر نیست.');
      }
    }
  }

  // ==========================================
  // تبدیل اعداد
  // ==========================================

  private toScaledInt(value: string | number, scale: number): bigint {
    const input = String(value);

    if (!/^\d+(\.\d+)?$/.test(input)) {
      throw new BadRequestException('مقدار عددی واردشده معتبر نیست.');
    }

    const [integerPart, decimalPart = ''] = input.split('.');

    const scaleDigits = String(scale).length - 1;

    if (decimalPart.length > scaleDigits) {
      throw new BadRequestException('تعداد ارقام اعشاری واردشده معتبر نیست.');
    }

    const paddedDecimal = decimalPart.padEnd(scaleDigits, '0');

    return BigInt(integerPart) * BigInt(scale) + BigInt(paddedDecimal || '0');
  }

  private formatMoney(value: bigint): string {
    const integerPart = value / 100n;
    const decimalPart = String(value % 100n).padStart(2, '0');

    return `${integerPart}.${decimalPart}`;
  }

  private formatQuantity(value: bigint): string {
    const integerPart = value / 1000n;
    const decimalPart = String(value % 1000n).padStart(3, '0');

    return `${integerPart}.${decimalPart}`;
  }

  private calculateLineTotal(
    quantity: string | number,
    unitPrice: string | number,
  ): bigint {
    const quantityMilli = this.toScaledInt(quantity, 1000);
    const priceCents = this.toScaledInt(unitPrice, 100);

    return (quantityMilli * priceCents + 500n) / 1000n;
  }

  // ==========================================
  // تاریخ فروش
  // ==========================================

  private formatSaleDate(date?: string): string {
    if (!date) {
      return new Date().toISOString().slice(0, 10);
    }

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      throw new BadRequestException('تاریخ فروش معتبر نیست.');
    }

    return date.slice(0, 10);
  }

  // ==========================================
  // شماره فاکتور
  // ==========================================

  private generateInvoiceNumber(): string {
    const now = new Date();

    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('');

    const random = Math.random().toString(16).slice(2, 10).toUpperCase();

    return `SAL-${date}-${random}`;
  }

  // ==========================================
  // بررسی مشتری
  // ==========================================

  private async validateCustomer(
    manager: EntityManager,
    shopId: string,
    customerId?: string | null,
  ): Promise<Customer | null> {
    if (!customerId) {
      return null;
    }

    this.validateIds(customerId);

    const customer = await manager.getRepository(Customer).findOne({
      where: {
        id: customerId,
        shopId,
        isActive: true,
      },
    });

    if (!customer) {
      throw new NotFoundException('مشتری پیدا نشد یا غیرفعال است.');
    }

    return customer;
  }

  // ==========================================
  // بررسی محصول، تنوع و واحد
  // ==========================================

  private async validateSaleItems(
    manager: EntityManager,
    shopId: string,
    items: CreateSaleDto['items'],
  ) {
    // اعتبارسنجی شناسه‌ها و ورودی‌ها
    for (const item of items) {
      this.validateIds(item.productId, item.unitId);

      if (!item.variantId) {
        throw new BadRequestException(
          'برای فروش لباس آماده، انتخاب رنگ و سایز الزامی است.',
        );
      }

      this.validateIds(item.variantId);

      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        throw new BadRequestException('تعداد لباس باید بیشتر از صفر باشد.');
      }

      if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
        throw new BadRequestException('قیمت هر لباس معتبر نیست.');
      }
    }

    const productIds = [...new Set(items.map((item) => item.productId))];
    const variantIds = [...new Set(items.map((item) => item.variantId!))];
    const unitIds = [...new Set(items.map((item) => item.unitId))];

    const productRepo = manager.getRepository(Product);
    const variantRepo = manager.getRepository(ProductVariant);
    const unitRepo = manager.getRepository(Unit);

    // دریافت گروهی محصولات
    const products = await productRepo.find({
      where: {
        id: In(productIds),
        shopId,
        isActive: true,
      },
    });

    // دریافت گروهی تنوع‌ها
    const variants = await variantRepo.find({
      where: {
        id: In(variantIds),
        isActive: true,
      },
    });

    // دریافت گروهی واحدها
    const units = await unitRepo.find({
      where: {
        id: In(unitIds),
        isActive: true,
      },
    });

    const productMap = new Map(
      products.map((product) => [String(product.id), product]),
    );

    const variantMap = new Map(
      variants.map((variant) => [String(variant.id), variant]),
    );

    const unitMap = new Map(units.map((unit) => [String(unit.id), unit]));

    // اعتبارسنجی و آماده‌سازی اقلام
    return items.map((item) => {
      const product = productMap.get(String(item.productId));

      if (!product) {
        throw new NotFoundException('محصول پیدا نشد یا غیرفعال است.');
      }

      if (product.productType !== ProductType.FINISHED_CLOTHING) {
        throw new BadRequestException('فقط لباس‌های آماده قابل فروش هستند.');
      }

      const variant = variantMap.get(String(item.variantId));

      if (!variant || String(variant.productId) !== String(product.id)) {
        throw new NotFoundException('تنوع انتخاب‌شده پیدا نشد یا غیرفعال است.');
      }

      if (!variant.colorId || !variant.sizeId) {
        throw new BadRequestException('تنوع لباس باید دارای رنگ و سایز باشد.');
      }

      const unit = unitMap.get(String(item.unitId));

      if (!unit) {
        throw new NotFoundException('واحد انتخاب‌شده پیدا نشد یا غیرفعال است.');
      }

      if (
        unit.category !== UnitCategory.MEASUREMENT ||
        unit.symbol.toLowerCase() !== 'pcs'
      ) {
        throw new BadRequestException(
          'واحد فروش لباس آماده باید عدد (pcs) باشد.',
        );
      }

      const quantity = this.formatQuantity(
        this.toScaledInt(item.quantity, 1000),
      );

      const lineTotalCents = this.calculateLineTotal(
        item.quantity,
        item.unitPrice,
      );

      return {
        product,
        variant,
        unit,
        quantity,
        unitPrice: this.formatMoney(this.toScaledInt(item.unitPrice, 100)),
        lineTotal: this.formatMoney(lineTotalCents),
        lineTotalCents,
      };
    });
  }

  // ==========================================
  // دریافت انبار لباس آماده
  // ==========================================

  private async getFinishedWarehouse(
    manager: EntityManager,
    shopId: string,
  ): Promise<Warehouse> {
    const warehouse = await manager.getRepository(Warehouse).findOne({
      where: {
        shopId,
        warehouseType: WarehouseType.FINISHED_CLOTHING,
        isActive: true,
      },
    });

    if (!warehouse) {
      throw new NotFoundException('انبار لباس آماده پیدا نشد یا غیرفعال است.');
    }

    return warehouse;
  }

  // ==========================================
  // ثبت اقلام فروش و کاهش موجودی
  // ==========================================

  private async createSaleItems(
    manager: EntityManager,
    sale: Sale,
    shopId: string,
    createdBy: string,
    items: CreateSaleDto['items'],
  ): Promise<bigint> {
    const warehouse = await this.getFinishedWarehouse(manager, shopId);

    // اعتبارسنجی گروهی اقلام فروش
    const validatedItems = await this.validateSaleItems(manager, shopId, items);

    let totalCents = 0n;

    // ساخت اقلام فاکتور
    const saleItems = validatedItems.map((validated) => {
      totalCents += validated.lineTotalCents;

      return manager.getRepository(SaleItem).create({
        saleId: sale.id,
        productId: validated.product.id,
        variantId: validated.variant.id,
        unitId: validated.unit.id,
        quantity: validated.quantity,
        unitPrice: validated.unitPrice,
        lineTotal: validated.lineTotal,
      });
    });

    // ذخیره گروهی اقلام فروش
    await manager.getRepository(SaleItem).save(saleItems);

    // ساخت اطلاعات خروج موجودی
    const stockItems: RemoveStockParams[] = validatedItems.map((validated) => ({
      shopId,
      warehouseId: warehouse.id,
      productId: validated.product.id,
      variantId: validated.variant.id,
      unitId: validated.unit.id,
      quantity: validated.quantity,
      referenceType: InventoryReferenceType.SALE,
      referenceId: sale.id,
      createdBy,
      notes: `فروش فاکتور ${sale.invoiceNumber}`,
    }));

    // کاهش گروهی موجودی
    await this.inventoryService.removeStockBatch(manager, stockItems);

    return totalCents;
  }

  // ==========================================
  // ثبت پرداخت‌های اولیه
  // ==========================================

  private async createSalePayments(
    manager: EntityManager,
    sale: Sale,
    createdBy: string,
    payments: CreateSaleDto['payments'],
  ): Promise<bigint> {
    let paidCents = 0n;

    if (!payments?.length) {
      return paidCents;
    }

    for (const payment of payments) {
      const amountCents = this.toScaledInt(payment.amount, 100);

      if (amountCents <= 0n) {
        throw new BadRequestException('مبلغ پرداخت باید بیشتر از صفر باشد.');
      }

      const salePayment = manager.getRepository(SalePayment).create({
        saleId: sale.id,
        amount: this.formatMoney(amountCents),
        paymentMethod: payment.paymentMethod,
        paymentDate: payment.paymentDate
          ? new Date(payment.paymentDate)
          : new Date(),
        notes: payment.notes ?? null,
        createdById: createdBy,
      });

      await manager.getRepository(SalePayment).save(salePayment);

      paidCents += amountCents;
    }

    return paidCents;
  }

  // ==========================================
  // دریافت فروش با روابط
  // ==========================================

  private async getSaleDetails(
    manager: EntityManager,
    saleId: string,
    shopId: string,
  ) {
    return manager.getRepository(Sale).findOne({
      where: {
        id: saleId,
        shopId,
      },
      relations: {
        customer: true,
        items: {
          product: true,
          variant: {
            color: true,
            size: true,
          },
          unit: true,
        },
        payments: true,
        refunds: true,
      },
    });
  }

  // ==========================================
  // ثبت فروش
  // ==========================================

  async create(userId: string, shopId: string, dto: CreateSaleDto) {
    this.validateIds(userId, shopId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    if (!dto.items?.length) {
      throw new BadRequestException('حداقل یک قلم لباس برای فروش انتخاب کنید.');
    }

    return this.dataSource.transaction(async (manager) => {
      const customer = await this.validateCustomer(
        manager,
        shopId,
        dto.customerId,
      );

      const sale = manager.getRepository(Sale).create({
        shopId,
        customerId: customer?.id ?? null,
        invoiceNumber: this.generateInvoiceNumber(),
        saleDate: this.formatSaleDate(dto.saleDate),
        totalAmount: '0.00',
        paidAmount: '0.00',
        dueAmount: '0.00',
        status: SaleStatus.COMPLETED,
        notes: dto.notes ?? null,
        createdById: userId,
      });

      const savedSale: Sale = await manager.getRepository(Sale).save(sale);

      const totalCents = await this.createSaleItems(
        manager,
        savedSale,
        shopId,
        userId,
        dto.items,
      );

      const paidCents = await this.createSalePayments(
        manager,
        savedSale,
        userId,
        dto.payments,
      );

      if (paidCents > totalCents) {
        throw new BadRequestException(
          'مجموع پرداخت‌ها نمی‌تواند بیشتر از مبلغ کل فروش باشد.',
        );
      }

      if (!customer && paidCents !== totalCents) {
        throw new BadRequestException(
          'برای فروش بدون ثبت مشتری، پرداخت کامل مبلغ الزامی است.',
        );
      }

      savedSale.totalAmount = this.formatMoney(totalCents);
      savedSale.paidAmount = this.formatMoney(paidCents);
      savedSale.dueAmount = this.formatMoney(totalCents - paidCents);

      await manager.getRepository(Sale).save(savedSale);

      return {
        message: 'فروش با موفقیت ثبت شد.',
        sale: await this.getSaleDetails(manager, savedSale.id, shopId),
      };
    });
  }

  // ==========================================
  // فهرست فروش‌ها
  // ==========================================

  async findAll(
    userId: string,
    shopId: string,
    page = 1,
    limit = 10,
    search?: string,
    status?: SaleStatus,
  ) {
    this.validateIds(userId, shopId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException(
        'شماره صفحه یا تعداد موارد درخواستی معتبر نیست.',
      );
    }

    const query = this.dataSource
      .getRepository(Sale)
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.customer', 'customer')
      .where('sale.shopId = :shopId', { shopId });

    if (search?.trim()) {
      query.andWhere(
        `(
          sale.invoiceNumber ILIKE :search
          OR customer.name ILIKE :search
          OR customer.phone ILIKE :search
        )`,
        {
          search: `%${search.trim()}%`,
        },
      );
    }

    if (status) {
      query.andWhere('sale.status = :status', { status });
    }

    query
      .orderBy('sale.saleDate', 'DESC')
      .addOrderBy('sale.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();

    const totalPages = Math.ceil(total / limit);

    return {
      message: 'فهرست فروش‌ها با موفقیت دریافت شد.',
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  // ==========================================
  // جزئیات فروش
  // ==========================================

  async findOne(userId: string, shopId: string, saleId: string) {
    this.validateIds(userId, shopId, saleId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const sale = await this.getSaleDetails(
      this.dataSource.manager,
      saleId,
      shopId,
    );

    if (!sale) {
      throw new NotFoundException('فروش پیدا نشد.');
    }

    return {
      message: 'جزئیات فروش با موفقیت دریافت شد.',
      sale,
    };
  }

  // ==========================================
  // قفل فروش برای عملیات مالی
  // ==========================================

  private async lockSale(
    manager: EntityManager,
    shopId: string,
    saleId: string,
  ): Promise<Sale> {
    const sale = await manager
      .getRepository(Sale)
      .createQueryBuilder('sale')
      .where('sale.id = :saleId', { saleId })
      .andWhere('sale.shopId = :shopId', { shopId })
      .setLock('pessimistic_write')
      .getOne();

    if (!sale) {
      throw new NotFoundException('فروش پیدا نشد.');
    }

    return sale;
  }

  // ==========================================
  // محاسبه مبالغ پرداخت و بازپرداخت
  // ==========================================

  private async calculateRefundableAmount(
    manager: EntityManager,
    saleId: string,
    excludeRefundId?: string,
  ): Promise<{
    totalPaid: bigint;
    totalRefunded: bigint;
    refundableAmount: bigint;
  }> {
    const payments = await manager.getRepository(SalePayment).find({
      where: { saleId },
    });

    const refunds = await manager.getRepository(SaleRefund).find({
      where: { saleId },
    });

    const totalPaid = payments.reduce(
      (sum, payment) => sum + this.toScaledInt(payment.amount, 100),
      0n,
    );

    const totalRefunded = refunds
      .filter((refund) => refund.id !== excludeRefundId)
      .reduce((sum, refund) => sum + this.toScaledInt(refund.amount, 100), 0n);

    if (totalRefunded > totalPaid) {
      throw new BadRequestException(
        'مجموع بازپرداخت‌ها نمی‌تواند بیشتر از مجموع پرداخت‌های مشتری باشد.',
      );
    }

    return {
      totalPaid,
      totalRefunded,
      refundableAmount: totalPaid - totalRefunded,
    };
  }

  // ==========================================
  // محاسبه مجدد پرداخت‌های فروش
  // ==========================================

  private async recalculateSalePayments(
    manager: EntityManager,
    sale: Sale,
  ): Promise<bigint> {
    const payments = await manager.getRepository(SalePayment).find({
      where: {
        saleId: sale.id,
      },
    });

    const paidCents = payments.reduce(
      (sum, payment) => sum + this.toScaledInt(payment.amount, 100),
      0n,
    );

    const totalCents = this.toScaledInt(sale.totalAmount, 100);

    const refunds = await manager.getRepository(SaleRefund).find({
      where: {
        saleId: sale.id,
      },
    });

    const totalRefunded = refunds.reduce(
      (sum, refund) => sum + this.toScaledInt(refund.amount, 100),
      0n,
    );

    if (paidCents > totalCents) {
      throw new BadRequestException(
        'مجموع پرداخت‌ها نمی‌تواند بیشتر از مبلغ کل فروش باشد.',
      );
    }

    if (totalRefunded > paidCents) {
      throw new BadRequestException(
        'مبلغ پرداخت‌ها نمی‌تواند کمتر از مجموع بازپرداخت‌های ثبت‌شده باشد.',
      );
    }

    if (!sale.customerId && paidCents !== totalCents) {
      throw new BadRequestException(
        'برای فروش بدون ثبت مشتری، پرداخت کامل مبلغ الزامی است.',
      );
    }

    sale.paidAmount = this.formatMoney(paidCents);
    sale.dueAmount = this.formatMoney(totalCents - paidCents);

    await manager.getRepository(Sale).save(sale);

    return paidCents;
  }

  // ==========================================
  // ویرایش فروش
  // ==========================================

  async update(
    userId: string,
    shopId: string,
    saleId: string,
    dto: UpdateSaleDto,
  ) {
    this.validateIds(userId, shopId, saleId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const saleRepository = manager.getRepository(Sale);

      await this.lockSale(manager, shopId, saleId);

      const sale = await saleRepository.findOne({
        where: {
          id: saleId,
          shopId,
        },
        relations: {
          customer: true,
          items: true,
          payments: true,
        },
      });

      if (!sale) {
        throw new NotFoundException('فروش پیدا نشد.');
      }

      if (sale.status === SaleStatus.CANCELLED) {
        throw new BadRequestException('فروش لغوشده قابل ویرایش نیست.');
      }

      const customerId =
        dto.customerId !== undefined ? dto.customerId : sale.customerId;

      const customer = await this.validateCustomer(manager, shopId, customerId);

      if (dto.items !== undefined) {
        if (!dto.items.length) {
          throw new BadRequestException(
            'حداقل یک قلم لباس برای فروش انتخاب کنید.',
          );
        }

        const warehouse = await this.getFinishedWarehouse(manager, shopId);

        for (const oldItem of sale.items) {
          await this.inventoryService.addStock(manager, {
            shopId,
            warehouseId: warehouse.id,
            productId: oldItem.productId,
            variantId: oldItem.variantId,
            unitId: oldItem.unitId,
            quantity: oldItem.quantity,
            referenceType: InventoryReferenceType.SALE,
            referenceId: sale.id,
            createdBy: userId,
            notes: `برگشت موجودی هنگام ویرایش فاکتور ${sale.invoiceNumber}`,
          });
        }

        await manager.getRepository(SaleItem).delete({
          saleId: sale.id,
        });

        const totalCents = await this.createSaleItems(
          manager,
          sale,
          shopId,
          userId,
          dto.items,
        );

        const paidCents = sale.payments.reduce(
          (sum, payment) => sum + this.toScaledInt(payment.amount, 100),
          0n,
        );

        const refundSummary = await this.calculateRefundableAmount(
          manager,
          sale.id,
        );

        if (paidCents > totalCents) {
          throw new BadRequestException(
            'مبلغ پرداخت‌شده بیشتر از مبلغ جدید فروش است.',
          );
        }

        if (refundSummary.totalRefunded > paidCents) {
          throw new BadRequestException(
            'مجموع بازپرداخت‌ها بیشتر از پرداخت‌های فروش جدید است.',
          );
        }

        if (!customer && paidCents !== totalCents) {
          throw new BadRequestException(
            'برای فروش بدون ثبت مشتری، پرداخت کامل مبلغ الزامی است.',
          );
        }

        sale.totalAmount = this.formatMoney(totalCents);
        sale.paidAmount = this.formatMoney(paidCents);
        sale.dueAmount = this.formatMoney(totalCents - paidCents);
      } else if (dto.customerId !== undefined && !customer) {
        const paidCents = this.toScaledInt(sale.paidAmount, 100);

        const totalCents = this.toScaledInt(sale.totalAmount, 100);

        if (paidCents !== totalCents) {
          throw new BadRequestException(
            'برای تبدیل فروش به فروش بدون مشتری، ابتدا تمام باقی‌مانده را پرداخت کنید.',
          );
        }
      }

      sale.customerId = customer?.id ?? null;

      if (dto.saleDate !== undefined) {
        sale.saleDate = this.formatSaleDate(dto.saleDate);
      }

      if (dto.notes !== undefined) {
        sale.notes = dto.notes;
      }

      await saleRepository.update(
        {
          id: sale.id,
          shopId,
        },
        {
          customerId: sale.customerId,
          saleDate: sale.saleDate,
          notes: sale.notes,
          totalAmount: sale.totalAmount,
          paidAmount: sale.paidAmount,
          dueAmount: sale.dueAmount,
        },
      );

      return {
        message: 'فروش با موفقیت ویرایش شد.',
        sale: await this.getSaleDetails(manager, sale.id, shopId),
      };
    });
  }

  // ==========================================
  // لغو فروش و برگشت موجودی
  // ==========================================

  async cancel(userId: string, shopId: string, saleId: string) {
    this.validateIds(userId, shopId, saleId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      await this.lockSale(manager, shopId, saleId);

      const sale = await manager.getRepository(Sale).findOne({
        where: {
          id: saleId,
          shopId,
        },
        relations: {
          items: true,
        },
      });

      if (!sale) {
        throw new NotFoundException('فروش پیدا نشد.');
      }

      if (sale.status === SaleStatus.CANCELLED) {
        throw new BadRequestException('این فروش قبلاً لغو شده است.');
      }

      const warehouse = await this.getFinishedWarehouse(manager, shopId);

      for (const item of sale.items) {
        await this.inventoryService.addStock(manager, {
          shopId,
          warehouseId: warehouse.id,
          productId: item.productId,
          variantId: item.variantId,
          unitId: item.unitId,
          quantity: item.quantity,
          referenceType: InventoryReferenceType.SALE,
          referenceId: sale.id,
          createdBy: userId,
          notes: `برگشت موجودی بابت لغو فاکتور ${sale.invoiceNumber}`,
        });
      }

      sale.status = SaleStatus.CANCELLED;

      await manager.getRepository(Sale).update(
        {
          id: sale.id,
          shopId,
        },
        {
          status: SaleStatus.CANCELLED,
        },
      );

      return {
        message: 'فروش با موفقیت لغو شد و موجودی لباس‌ها برگشت داده شد.',
        sale: await this.getSaleDetails(manager, sale.id, shopId),
      };
    });
  }

  // ==========================================
  // ثبت پرداخت جدید
  // ==========================================

  async createPayment(
    userId: string,
    shopId: string,
    saleId: string,
    dto: CreateSalePaymentDto,
  ) {
    this.validateIds(userId, shopId, saleId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const sale = await this.lockSale(manager, shopId, saleId);

      if (sale.status === SaleStatus.CANCELLED) {
        throw new BadRequestException(
          'برای فروش لغوشده نمی‌توان پرداخت ثبت کرد.',
        );
      }

      const amountCents = this.toScaledInt(dto.amount, 100);

      if (amountCents <= 0n) {
        throw new BadRequestException('مبلغ پرداخت باید بیشتر از صفر باشد.');
      }

      const payment = manager.getRepository(SalePayment).create({
        saleId: sale.id,
        amount: this.formatMoney(amountCents),
        paymentMethod: dto.paymentMethod,
        paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
        notes: dto.notes ?? null,
        createdById: userId,
      });

      await manager.getRepository(SalePayment).save(payment);

      await this.recalculateSalePayments(manager, sale);

      return {
        message: 'پرداخت با موفقیت ثبت شد.',
        sale: await this.getSaleDetails(manager, sale.id, shopId),
      };
    });
  }

  // ==========================================
  // ویرایش پرداخت
  // ==========================================

  async updatePayment(
    userId: string,
    shopId: string,
    saleId: string,
    paymentId: string,
    dto: UpdateSalePaymentDto,
  ) {
    this.validateIds(userId, shopId, saleId, paymentId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('حداقل یک مورد برای ویرایش وارد کنید.');
    }

    return this.dataSource.transaction(async (manager) => {
      const sale = await this.lockSale(manager, shopId, saleId);

      if (sale.status === SaleStatus.CANCELLED) {
        throw new BadRequestException('پرداخت فروش لغوشده قابل ویرایش نیست.');
      }

      const paymentRepository = manager.getRepository(SalePayment);

      const payment = await paymentRepository.findOne({
        where: {
          id: paymentId,
          saleId: sale.id,
        },
      });

      if (!payment) {
        throw new NotFoundException('پرداخت پیدا نشد.');
      }

      if (dto.amount !== undefined) {
        const amountCents = this.toScaledInt(dto.amount, 100);

        if (amountCents <= 0n) {
          throw new BadRequestException('مبلغ پرداخت باید بیشتر از صفر باشد.');
        }

        payment.amount = this.formatMoney(amountCents);
      }

      if (dto.paymentMethod !== undefined) {
        payment.paymentMethod = dto.paymentMethod;
      }

      if (dto.paymentDate !== undefined) {
        payment.paymentDate = new Date(dto.paymentDate);
      }

      if (dto.notes !== undefined) {
        payment.notes = dto.notes;
      }

      await paymentRepository.save(payment);

      await this.recalculateSalePayments(manager, sale);

      return {
        message: 'پرداخت با موفقیت ویرایش شد.',
        sale: await this.getSaleDetails(manager, sale.id, shopId),
      };
    });
  }

  // ==========================================
  // حذف پرداخت
  // ==========================================

  async deletePayment(
    userId: string,
    shopId: string,
    saleId: string,
    paymentId: string,
  ) {
    this.validateIds(userId, shopId, saleId, paymentId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const sale = await this.lockSale(manager, shopId, saleId);

      if (sale.status === SaleStatus.CANCELLED) {
        throw new BadRequestException('پرداخت فروش لغوشده قابل حذف نیست.');
      }

      const payment = await manager.getRepository(SalePayment).findOne({
        where: {
          id: paymentId,
          saleId: sale.id,
        },
      });

      if (!payment) {
        throw new NotFoundException('پرداخت پیدا نشد.');
      }

      await manager.getRepository(SalePayment).delete({
        id: payment.id,
        saleId: sale.id,
      });

      await this.recalculateSalePayments(manager, sale);

      return {
        message: 'پرداخت با موفقیت حذف شد.',
        sale: await this.getSaleDetails(manager, sale.id, shopId),
      };
    });
  }

  // ==========================================
  // ثبت بازپرداخت
  // ==========================================

  async createRefund(
    userId: string,
    shopId: string,
    saleId: string,
    dto: CreateSaleRefundDto,
  ) {
    this.validateIds(userId, shopId, saleId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const sale = await this.lockSale(manager, shopId, saleId);

      const amountCents = this.toScaledInt(dto.amount, 100);

      if (amountCents <= 0n) {
        throw new BadRequestException('مبلغ بازپرداخت باید بیشتر از صفر باشد.');
      }

      const summary = await this.calculateRefundableAmount(manager, sale.id);

      if (amountCents > summary.refundableAmount) {
        throw new BadRequestException(
          `مبلغ قابل بازپرداخت فقط ${this.formatMoney(summary.refundableAmount)} افغانی است.`,
        );
      }

      const refund = manager.getRepository(SaleRefund).create({
        saleId: sale.id,
        amount: this.formatMoney(amountCents),
        paymentMethod: dto.paymentMethod,
        refundDate: dto.refundDate ? new Date(dto.refundDate) : new Date(),
        notes: dto.notes ?? null,
        createdById: userId,
      });

      await manager.getRepository(SaleRefund).save(refund);

      const updatedSummary = await this.calculateRefundableAmount(
        manager,
        sale.id,
      );

      return {
        message: 'بازپرداخت با موفقیت ثبت شد.',
        refund,
        financialSummary: {
          totalPaid: this.formatMoney(updatedSummary.totalPaid),
          totalRefunded: this.formatMoney(updatedSummary.totalRefunded),
          refundableAmount: this.formatMoney(updatedSummary.refundableAmount),
        },
      };
    });
  }

  // ==========================================
  // فهرست بازپرداخت‌ها
  // ==========================================

  async findRefunds(userId: string, shopId: string, saleId: string) {
    this.validateIds(userId, shopId, saleId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const sale = await this.dataSource.getRepository(Sale).findOne({
      where: {
        id: saleId,
        shopId,
      },
    });

    if (!sale) {
      throw new NotFoundException('فروش پیدا نشد.');
    }

    const refunds = await this.dataSource.getRepository(SaleRefund).find({
      where: {
        saleId: sale.id,
      },
      relations: {
        createdBy: true,
      },
      order: {
        refundDate: 'DESC',
        id: 'DESC',
      },
    });

    const summary = await this.calculateRefundableAmount(
      this.dataSource.manager,
      sale.id,
    );

    return {
      message: 'فهرست بازپرداخت‌ها با موفقیت دریافت شد.',
      data: refunds,
      financialSummary: {
        totalPaid: this.formatMoney(summary.totalPaid),
        totalRefunded: this.formatMoney(summary.totalRefunded),
        refundableAmount: this.formatMoney(summary.refundableAmount),
      },
    };
  }

  // ==========================================
  // ویرایش بازپرداخت
  // ==========================================

  async updateRefund(
    userId: string,
    shopId: string,
    saleId: string,
    refundId: string,
    dto: UpdateSaleRefundDto,
  ) {
    this.validateIds(userId, shopId, saleId, refundId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('حداقل یک مورد برای ویرایش وارد کنید.');
    }

    return this.dataSource.transaction(async (manager) => {
      const sale = await this.lockSale(manager, shopId, saleId);

      const refundRepository = manager.getRepository(SaleRefund);

      const refund = await refundRepository.findOne({
        where: {
          id: refundId,
          saleId: sale.id,
        },
      });

      if (!refund) {
        throw new NotFoundException('بازپرداخت پیدا نشد.');
      }

      if (dto.amount !== undefined) {
        const amountCents = this.toScaledInt(dto.amount, 100);

        if (amountCents <= 0n) {
          throw new BadRequestException(
            'مبلغ بازپرداخت باید بیشتر از صفر باشد.',
          );
        }

        const summary = await this.calculateRefundableAmount(
          manager,
          sale.id,
          refund.id,
        );

        if (amountCents > summary.refundableAmount) {
          throw new BadRequestException(
            `مبلغ قابل بازپرداخت فقط ${this.formatMoney(summary.refundableAmount)} افغانی است.`,
          );
        }

        refund.amount = this.formatMoney(amountCents);
      }

      if (dto.paymentMethod !== undefined) {
        refund.paymentMethod = dto.paymentMethod;
      }

      if (dto.refundDate !== undefined) {
        refund.refundDate = new Date(dto.refundDate);
      }

      if (dto.notes !== undefined) {
        refund.notes = dto.notes;
      }

      await refundRepository.save(refund);

      const summary = await this.calculateRefundableAmount(manager, sale.id);

      return {
        message: 'بازپرداخت با موفقیت ویرایش شد.',
        refund,
        financialSummary: {
          totalPaid: this.formatMoney(summary.totalPaid),
          totalRefunded: this.formatMoney(summary.totalRefunded),
          refundableAmount: this.formatMoney(summary.refundableAmount),
        },
      };
    });
  }

  // ==========================================
  // حذف بازپرداخت
  // ==========================================

  async deleteRefund(
    userId: string,
    shopId: string,
    saleId: string,
    refundId: string,
  ) {
    this.validateIds(userId, shopId, saleId, refundId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const sale = await this.lockSale(manager, shopId, saleId);

      const refund = await manager.getRepository(SaleRefund).findOne({
        where: {
          id: refundId,
          saleId: sale.id,
        },
      });

      if (!refund) {
        throw new NotFoundException('بازپرداخت پیدا نشد.');
      }

      await manager.getRepository(SaleRefund).delete({
        id: refund.id,
        saleId: sale.id,
      });

      const summary = await this.calculateRefundableAmount(manager, sale.id);

      return {
        message: 'بازپرداخت با موفقیت حذف شد.',
        financialSummary: {
          totalPaid: this.formatMoney(summary.totalPaid),
          totalRefunded: this.formatMoney(summary.totalRefunded),
          refundableAmount: this.formatMoney(summary.refundableAmount),
        },
      };
    });
  }
}
