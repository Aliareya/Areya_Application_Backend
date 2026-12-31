import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';

import { Sale } from '../sales/entities/sale.entity';
import { SalePayment } from '../sales/entities/sale-payment.entity';
import { SaleRefund } from '../sales/entities/sale-refund.entity';
import { Shop } from '../shops/entities/shop.entity';

import { AccessControlService } from '../../common/access-control/access-control.service';
import {
  Purchase,
  PurchaseStatus,
} from '../purchases/entities/purchase.entity';
import { PurchasePayment } from '../purchases/entities/purchase-payment.entity';
import { Inventory } from '../inventory/entities/inventory.entity';
import { InventoryTransaction } from '../inventory/entities/inventory-transaction.entity';
import { Warehouse } from '../warehouses/entities/warehouse.entity';
import { InventoryReportQueryDto } from './dto/inventory-report-query.dto';
import {
  InventoryReferenceType,
  InventoryTransactionType,
} from '../inventory/enums/inventory.enum';

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Sale)
    private readonly saleRepository: Repository<Sale>,

    @InjectRepository(SalePayment)
    private readonly paymentRepository: Repository<SalePayment>,

    @InjectRepository(SaleRefund)
    private readonly refundRepository: Repository<SaleRefund>,

    @InjectRepository(Shop)
    private readonly shopRepository: Repository<Shop>,

    private readonly accessControlService: AccessControlService,

    @InjectRepository(Purchase)
    private readonly purchaseRepository: Repository<Purchase>,

    @InjectRepository(PurchasePayment)
    private readonly purchasePaymentRepository: Repository<PurchasePayment>,

    @InjectRepository(Inventory)
    private readonly inventoryRepository: Repository<Inventory>,

    @InjectRepository(InventoryTransaction)
    private readonly inventoryTransactionRepository: Repository<InventoryTransaction>,

    @InjectRepository(Warehouse)
    private readonly warehouseRepository: Repository<Warehouse>,
  ) {}

  // ==========================================
  // 1. بررسی اعتبار تاریخ
  // ==========================================

  private validateDate(date: string): void {
    // بررسی قالب تاریخ به شکل YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException(
        'قالب تاریخ درست نیست. از قالب YYYY-MM-DD استفاده کنید.',
      );
    }

    // تبدیل تاریخ به یک شیء قابل بررسی
    const parsedDate = new Date(`${date}T00:00:00.000Z`);

    // بررسی معتبر بودن تاریخ واقعی
    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      throw new BadRequestException('تاریخ واردشده معتبر نیست.');
    }
  }

  // ==========================================
  // 2. ساخت محدوده تاریخ گزارش
  // ==========================================

  private getDateRange(startDate?: string, endDate?: string) {
    // بررسی اعتبار تاریخ شروع
    if (startDate) {
      this.validateDate(startDate);
    }

    // بررسی اعتبار تاریخ پایان
    if (endDate) {
      this.validateDate(endDate);
    }

    // تاریخ شروع نباید بعد از تاریخ پایان باشد
    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException(
        'تاریخ شروع باید قبل از تاریخ پایان یا برابر با آن باشد.',
      );
    }

    // شروع گزارش از ابتدای روز تعیین‌شده
    const start = startDate
      ? new Date(`${startDate}T00:00:00.000Z`)
      : undefined;

    let endExclusive: Date | undefined;

    if (endDate) {
      // روز بعد از تاریخ پایان را تعیین می‌کنیم
      endExclusive = new Date(`${endDate}T00:00:00.000Z`);

      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    }

    return {
      start,
      endExclusive,
    };
  }

  // ==========================================
  // 3. افزودن فیلتر تاریخ به Query
  // ==========================================

  private applyDateFilter(
    query: SelectQueryBuilder<any>,
    column: string,
    start?: Date,
    endExclusive?: Date,
  ) {
    // دریافت اطلاعات از تاریخ شروع به بعد
    if (start) {
      query.andWhere(`${column} >= :startDate`, {
        startDate: start,
      });
    }

    // دریافت اطلاعات تا قبل از روز بعد از تاریخ پایان
    if (endExclusive) {
      query.andWhere(`${column} < :endDateExclusive`, {
        endDateExclusive: endExclusive,
      });
    }

    return query;
  }

  // ==========================================
  // 4. تبدیل مبلغ به واحد کوچک پول
  // ==========================================

  private toCents(value: unknown): number {
    // مقدار خالی را صفر در نظر می‌گیریم
    if (value === null || value === undefined || value === '') {
      return 0;
    }

    const amount = String(value).trim();

    // بررسی قالب عدد
    if (!/^-?\d+(\.\d+)?$/.test(amount)) {
      throw new Error('مقدار مالی از دیتابیس معتبر نیست.');
    }

    const negative = amount.startsWith('-');
    const normalized = negative ? amount.slice(1) : amount;

    const [wholePart, decimalPart = ''] = normalized.split('.');

    // تبدیل بخش صحیح به واحد کوچک پول
    const whole = Number(wholePart) * 100;

    // گرفتن دو رقم اعشاری
    const firstTwoDecimals = decimalPart.padEnd(2, '0').slice(0, 2);

    let cents = whole + Number(firstTwoDecimals);

    // اگر رقم سوم اعشاری 5 یا بیشتر باشد، گرد می‌کنیم
    if (decimalPart.length > 2 && Number(decimalPart[2]) >= 5) {
      cents += 1;
    }

    return negative ? -cents : cents;
  }

  // ==========================================
  // 5. تبدیل واحد کوچک پول به مبلغ
  // ==========================================

  private fromCents(cents: number): number {
    return cents / 100;
  }

  // ==========================================
  // 6. تبدیل مقدار دیتابیس به عدد
  // ==========================================

  private toNumber(value: unknown): number {
    const result = Number(value ?? 0);

    return Number.isFinite(result) ? result : 0;
  }

  // ==========================================
  // 7. گزارش فروش
  // ==========================================

  async getSalesReport(
    userId: string,
    shopId: string,
    startDate?: string,
    endDate?: string,
  ) {
    // ------------------------------------------
    // مرحله اول: بررسی محدوده تاریخ
    // ------------------------------------------

    const { start, endExclusive } = this.getDateRange(startDate, endDate);

    // ------------------------------------------
    // مرحله دوم: دریافت اطلاعات پلورنځی
    // ------------------------------------------

    const shop = await this.shopRepository.findOne({
      where: {
        id: shopId,
      },
    });

    if (!shop) {
      throw new NotFoundException('پلورنځی پیدا نشد.');
    }

    // ------------------------------------------
    // مرحله سوم: بررسی صلاحیت دسترسی کاربر
    // ------------------------------------------

    await this.accessControlService.validateStoreShopAccess(
      userId,
      shop.storeId,
      shopId,
    );

    const COMPLETED = 'completed';
    const CANCELLED = 'cancelled';

    // ==========================================
    // 8. خلاصه اطلاعات فروش
    // ==========================================

    const salesQuery = this.saleRepository
      .createQueryBuilder('sale')

      // تعداد فروش‌های تکمیل‌شده
      .select(
        `
        COUNT(*) FILTER (
          WHERE sale.status = :completed
        )
        `,
        'completedCount',
      )

      // تعداد فروش‌های لغوشده
      .addSelect(
        `
        COUNT(*) FILTER (
          WHERE sale.status = :cancelled
        )
        `,
        'cancelledCount',
      )

      // مجموع مبلغ فروش‌های تکمیل‌شده
      .addSelect(
        `
        COALESCE(
          SUM(sale.totalAmount) FILTER (
            WHERE sale.status = :completed
          ),
          0
        )
        `,
        'totalSales',
      )

      // مجموع پرداخت ثبت‌شده فروش‌های تکمیل‌شده
      .addSelect(
        `
        COALESCE(
          SUM(sale.paidAmount) FILTER (
            WHERE sale.status = :completed
          ),
          0
        )
        `,
        'totalPaid',
      )

      // مجموع بدهی باقی‌مانده فروش‌های تکمیل‌شده
      .addSelect(
        `
        COALESCE(
          SUM(sale.dueAmount) FILTER (
            WHERE sale.status = :completed
          ),
          0
        )
        `,
        'totalDue',
      )

      // مجموع مبلغ فروش‌های لغوشده
      .addSelect(
        `
        COALESCE(
          SUM(sale.totalAmount) FILTER (
            WHERE sale.status = :cancelled
          ),
          0
        )
        `,
        'cancelledSalesAmount',
      )

      .where('sale.shopId = :shopId', {
        shopId,
      })

      .setParameters({
        completed: COMPLETED,
        cancelled: CANCELLED,
      });

    // تطبیق تاریخ فروش با محدوده گزارش
    this.applyDateFilter(salesQuery, 'sale.saleDate', start, endExclusive);

    const salesRaw = await salesQuery.getRawOne();

    // ==========================================
    // 9. خلاصه پرداخت‌های فروش
    // ==========================================

    const paymentsQuery = this.paymentRepository
      .createQueryBuilder('payment')

      .innerJoin('payment.sale', 'sale')

      // مجموع پرداخت فروش‌های تکمیل‌شده
      .select(
        `
        COALESCE(
          SUM(payment.amount) FILTER (
            WHERE sale.status = :completed
          ),
          0
        )
        `,
        'completedSalesReceived',
      )

      // مجموع پرداخت فروش‌های لغوشده
      .addSelect(
        `
        COALESCE(
          SUM(payment.amount) FILTER (
            WHERE sale.status = :cancelled
          ),
          0
        )
        `,
        'cancelledSalesReceived',
      )

      .where('sale.shopId = :shopId', {
        shopId,
      })

      .setParameters({
        completed: COMPLETED,
        cancelled: CANCELLED,
      });

    // تطبیق تاریخ پرداخت‌ها با محدوده گزارش
    this.applyDateFilter(
      paymentsQuery,
      'payment.paymentDate',
      start,
      endExclusive,
    );

    const paymentsRaw = await paymentsQuery.getRawOne();

    // ==========================================
    // 10. خلاصه بازپرداخت‌ها
    // ==========================================

    const refundsQuery = this.refundRepository
      .createQueryBuilder('refund')

      .innerJoin('refund.sale', 'sale')

      // مجموع بازپرداخت فروش‌های تکمیل‌شده
      .select(
        `
        COALESCE(
          SUM(refund.amount) FILTER (
            WHERE sale.status = :completed
          ),
          0
        )
        `,
        'completedSalesRefunded',
      )

      // مجموع بازپرداخت فروش‌های لغوشده
      .addSelect(
        `
        COALESCE(
          SUM(refund.amount) FILTER (
            WHERE sale.status = :cancelled
          ),
          0
        )
        `,
        'cancelledSalesRefunded',
      )

      .where('sale.shopId = :shopId', {
        shopId,
      })

      .setParameters({
        completed: COMPLETED,
        cancelled: CANCELLED,
      });

    // تطبیق تاریخ بازپرداخت‌ها با محدوده گزارش
    this.applyDateFilter(
      refundsQuery,
      'refund.refundDate',
      start,
      endExclusive,
    );

    const refundsRaw = await refundsQuery.getRawOne();

    // ==========================================
    // 11. محاسبه مکلفیت فعلی بازپرداخت
    // ==========================================
    //
    // این محاسبه تمام فروش‌های لغوشده را در نظر می‌گیرد،
    // نه فقط فروش‌های داخل محدوده تاریخ گزارش.
    //
    // برای هر فروش لغوشده:
    // مجموع پرداخت‌ها منهای مجموع بازپرداخت‌ها
    // برابر با مبلغ باقی‌مانده قابل بازپرداخت است.
    //
    // از دو زیرپرس‌وجوی جداگانه استفاده می‌کنیم
    // تا مبالغ پرداخت و بازپرداخت به‌صورت تکراری جمع نشوند.
    // ==========================================

    const obligationRaw = await this.saleRepository
      .createQueryBuilder('sale')

      .select(
        `
        COALESCE(
          SUM(
            GREATEST(
              COALESCE(
                (
                  SELECT SUM(payment.amount)
                  FROM sale_payments payment
                  WHERE payment.sale_id = sale.id
                ),
                0
              )
              -
              COALESCE(
                (
                  SELECT SUM(refund.amount)
                  FROM sale_refunds refund
                  WHERE refund.sale_id = sale.id
                ),
                0
              ),
              0
            )
          ),
          0
        )
        `,
        'amount',
      )

      .where('sale.shopId = :shopId', {
        shopId,
      })

      .andWhere('sale.status = :cancelled', {
        cancelled: CANCELLED,
      })

      .getRawOne();

    // ==========================================
    // 12. تبدیل اطلاعات دریافتی از دیتابیس
    // ==========================================

    const completedCount = this.toNumber(salesRaw?.completedCount);

    const cancelledCount = this.toNumber(salesRaw?.cancelledCount);

    const totalSales = this.toCents(salesRaw?.totalSales);

    const totalPaid = this.toCents(salesRaw?.totalPaid);

    const totalDue = this.toCents(salesRaw?.totalDue);

    const cancelledSalesAmount = this.toCents(salesRaw?.cancelledSalesAmount);

    const completedSalesReceived = this.toCents(
      paymentsRaw?.completedSalesReceived,
    );

    const cancelledSalesReceived = this.toCents(
      paymentsRaw?.cancelledSalesReceived,
    );

    const completedSalesRefunded = this.toCents(
      refundsRaw?.completedSalesRefunded,
    );

    const cancelledSalesRefunded = this.toCents(
      refundsRaw?.cancelledSalesRefunded,
    );

    const currentCancelledRefundObligation = this.toCents(
      obligationRaw?.amount,
    );

    // ==========================================
    // 13. محاسبات جریان نقدی
    // ==========================================

    // مجموع تمام پرداخت‌های دریافت‌شده
    const totalReceived = completedSalesReceived + cancelledSalesReceived;

    // مجموع تمام مبالغ بازپرداخت‌شده
    const totalRefunded = completedSalesRefunded + cancelledSalesRefunded;

    // خالص جریان نقدی در محدوده تاریخ گزارش
    const netReceived = totalReceived - totalRefunded;

    // خالص دریافتی فروش‌های تکمیل‌شده
    const completedSalesNetReceived =
      completedSalesReceived - completedSalesRefunded;

    // پول باقی‌مانده از فروش‌های لغوشده در محدوده گزارش
    const cancelledSalesCashRetained =
      cancelledSalesReceived - cancelledSalesRefunded;

    // ==========================================
    // 14. آماده‌سازی پاسخ نهایی
    // ==========================================

    return {
      success: true,

      message: 'گزارش فروش با موفقیت دریافت شد.',

      shop: {
        id: shop.id,
        name: shop.name,
      },

      filters: {
        startDate: startDate ?? null,
        endDate: endDate ?? null,
      },

      // خلاصه فروش‌ها
      sales: {
        completedCount,
        cancelledCount,

        totalSales: this.fromCents(totalSales),

        totalPaid: this.fromCents(totalPaid),

        totalDue: this.fromCents(totalDue),

        cancelledSalesAmount: this.fromCents(cancelledSalesAmount),
      },

      // خلاصه جریان نقدی
      cashFlow: {
        totalReceived: this.fromCents(totalReceived),

        totalRefunded: this.fromCents(totalRefunded),

        netReceived: this.fromCents(netReceived),

        // اطلاعات مالی فروش‌های تکمیل‌شده
        completedSales: {
          received: this.fromCents(completedSalesReceived),

          refunded: this.fromCents(completedSalesRefunded),

          netReceived: this.fromCents(completedSalesNetReceived),
        },

        // اطلاعات مالی فروش‌های لغوشده
        cancelledSales: {
          received: this.fromCents(cancelledSalesReceived),

          refunded: this.fromCents(cancelledSalesRefunded),

          // پول باقی‌مانده در محدوده تاریخ گزارش
          cashRetained: this.fromCents(cancelledSalesCashRetained),

          // مکلفیت فعلی بازپرداخت تمام فروش‌های لغوشده
          currentRefundObligation: this.fromCents(
            currentCancelledRefundObligation,
          ),
        },
      },
    };
  }

  async getPurchasesReport(
    userId: string,
    shopId: string,
    startDate?: string,
    endDate?: string,
  ) {
    // ==========================================
    // 1. بررسی محدوده تاریخ
    // ==========================================

    const { start, endExclusive } = this.getDateRange(startDate, endDate);

    // ==========================================
    // 2. دریافت اطلاعات دکان
    // ==========================================

    const shop = await this.shopRepository.findOne({
      where: { id: shopId },
    });

    if (!shop) {
      throw new NotFoundException('پلورنځی پیدا نشد.');
    }

    // ==========================================
    // 3. بررسی دسترسی کاربر
    // ==========================================

    await this.accessControlService.validateStoreShopAccess(
      userId,
      shop.storeId,
      shopId,
    );

    const COMPLETED = PurchaseStatus.COMPLETED;
    const CANCELLED = PurchaseStatus.CANCELLED;
    const DRAFT = PurchaseStatus.DRAFT;

    // ==========================================
    // 4. خلاصه خریدها
    // ==========================================

    const purchasesQuery = this.purchaseRepository
      .createQueryBuilder('purchase')

      // تعداد خریدهای تکمیل‌شده
      .select(
        `COUNT(*) FILTER (
        WHERE purchase.status = :completed
      )`,
        'completedCount',
      )

      // تعداد پیش‌نویس‌ها
      .addSelect(
        `COUNT(*) FILTER (
        WHERE purchase.status = :draft
      )`,
        'draftCount',
      )

      // تعداد خریدهای لغوشده
      .addSelect(
        `COUNT(*) FILTER (
        WHERE purchase.status = :cancelled
      )`,
        'cancelledCount',
      )

      // مجموع مبلغ خریدهای تکمیل‌شده
      .addSelect(
        `COALESCE(
        SUM(purchase.total_amount) FILTER (
          WHERE purchase.status = :completed
        ),
        0
      )`,
        'totalPurchases',
      )

      // مجموع مبلغ خریدهای لغوشده
      .addSelect(
        `COALESCE(
        SUM(purchase.total_amount) FILTER (
          WHERE purchase.status = :cancelled
        ),
        0
      )`,
        'cancelledPurchasesAmount',
      )

      // مجموع پرداخت‌های خریدهای تکمیل‌شده
      .addSelect(
        `COALESCE(
        SUM(
          (
            SELECT COALESCE(SUM(payment.amount), 0)
            FROM purchase_payments payment
            WHERE payment.purchase_id = purchase.id
          )
        ) FILTER (
          WHERE purchase.status = :completed
        ),
        0
      )`,
        'totalPaid',
      )

      // مجموع بدهی باقی‌مانده
      .addSelect(
        `COALESCE(
        SUM(
          GREATEST(
            purchase.total_amount::numeric -
            COALESCE(
              (
                SELECT SUM(payment.amount)
                FROM purchase_payments payment
                WHERE payment.purchase_id = purchase.id
              ),
              0
            ),
            0
          )
        ) FILTER (
          WHERE purchase.status = :completed
        ),
        0
      )`,
        'totalDue',
      )

      .where('purchase.shop_id = :shopId', {
        shopId,
      })

      .setParameters({
        completed: COMPLETED,
        cancelled: CANCELLED,
        draft: DRAFT,
      });

    // فیلتر تاریخ خرید
    this.applyDateFilter(
      purchasesQuery,
      'purchase.purchase_date',
      start,
      endExclusive,
    );

    const purchasesRaw = await purchasesQuery.getRawOne();

    // ==========================================
    // 5. جریان نقدی پرداخت‌ها
    // ==========================================

    const paymentsQuery = this.purchasePaymentRepository
      .createQueryBuilder('payment')

      .innerJoin('payment.purchase', 'purchase')

      .select(
        `COALESCE(
        SUM(payment.amount),
        0
      )`,
        'totalPaid',
      )

      .where('purchase.shop_id = :shopId', {
        shopId,
      })

      .andWhere('purchase.status = :completed', {
        completed: COMPLETED,
      });

    // فیلتر تاریخ پرداخت
    this.applyDateFilter(
      paymentsQuery,
      'payment.payment_date',
      start,
      endExclusive,
    );

    const paymentsRaw = await paymentsQuery.getRawOne();

    // ==========================================
    // 6. تبدیل مقادیر دریافتی از دیتابیس
    // ==========================================

    const completedCount = this.toNumber(purchasesRaw?.completedCount);

    const draftCount = this.toNumber(purchasesRaw?.draftCount);

    const cancelledCount = this.toNumber(purchasesRaw?.cancelledCount);

    const totalPurchases = this.toCents(purchasesRaw?.totalPurchases);

    const totalPaid = this.toCents(purchasesRaw?.totalPaid);

    const totalDue = this.toCents(purchasesRaw?.totalDue);

    const cancelledPurchasesAmount = this.toCents(
      purchasesRaw?.cancelledPurchasesAmount,
    );

    const periodPaid = this.toCents(paymentsRaw?.totalPaid);

    // ==========================================
    // 7. پاسخ نهایی گزارش خرید
    // ==========================================

    return {
      success: true,

      message: 'گزارش خریدها با موفقیت دریافت شد.',

      shop: {
        id: shop.id,
        name: shop.name,
      },

      filters: {
        startDate: startDate ?? null,
        endDate: endDate ?? null,
      },

      // خلاصه خریدها
      purchases: {
        completedCount,
        draftCount,
        cancelledCount,

        totalPurchases: this.fromCents(totalPurchases),

        totalPaid: this.fromCents(totalPaid),

        totalDue: this.fromCents(totalDue),

        cancelledPurchasesAmount: this.fromCents(cancelledPurchasesAmount),
      },

      // جریان نقدی
      cashFlow: {
        totalPaid: this.fromCents(periodPaid),
      },
    };
  }

  private async getInventoryDetails(
    shopId: string,
    query: InventoryReportQueryDto,
  ) {
    const qb = this.inventoryRepository
      .createQueryBuilder('inventory')
      .innerJoin('inventory.product', 'product')
      .innerJoin('inventory.warehouse', 'warehouse')
      .innerJoin('inventory.unit', 'unit')
      .leftJoin('inventory.variant', 'variant')
      .leftJoin('variant.color', 'color')
      .leftJoin('variant.size', 'size')

      .select('inventory.id', 'inventoryId')
      .addSelect('inventory.productId', 'productId')
      .addSelect('inventory.variantId', 'variantId')
      .addSelect('inventory.warehouseId', 'warehouseId')
      .addSelect('inventory.unitId', 'unitId')

      .addSelect('product.name', 'productName')
      .addSelect('product.code', 'productCode')
      .addSelect('product.productType', 'productType')

      .addSelect('warehouse.name', 'warehouseName')
      .addSelect('warehouse.code', 'warehouseCode')

      .addSelect('unit.name', 'unitName')
      .addSelect('unit.symbol', 'unitSymbol')

      .addSelect('variant.code', 'variantCode')
      .addSelect('variant.fabricType', 'fabricType')
      .addSelect('variant.widthCm', 'widthCm')

      .addSelect('color.name', 'colorName')
      .addSelect('size.name', 'sizeName')

      .addSelect('inventory.quantity', 'currentQuantity')

      .where('inventory.shopId = :shopId', { shopId });

    if (query.warehouseId) {
      qb.andWhere('inventory.warehouseId = :warehouseId', {
        warehouseId: query.warehouseId,
      });
    }

    if (query.productId) {
      qb.andWhere('inventory.productId = :productId', {
        productId: query.productId,
      });
    }

    if (query.productType) {
      qb.andWhere('product.productType = :productType', {
        productType: query.productType,
      });
    }

    return qb
      .orderBy('warehouse.name', 'ASC')
      .addOrderBy('product.name', 'ASC')
      .addOrderBy('variant.code', 'ASC')
      .getRawMany();
  }

  private async getInventoryMovements(
    shopId: string,
    query: InventoryReportQueryDto,
  ) {
    const { start, endExclusive } = this.getDateRange(
      query.startDate,
      query.endDate,
    );

    // گردش داخل دوره
    const movementQuery = this.inventoryTransactionRepository
      .createQueryBuilder('transaction')
      .select('transaction.warehouseId', 'warehouseId')
      .addSelect('transaction.productId', 'productId')
      .addSelect('transaction.variantId', 'variantId')
      .addSelect('transaction.unitId', 'unitId')

      .addSelect(
        `COALESCE(SUM(transaction.quantity) FILTER (
        WHERE transaction.transactionType = :inType
      ), 0)`,
        'totalIn',
      )
      .addSelect(
        `COALESCE(SUM(transaction.quantity) FILTER (
        WHERE transaction.transactionType = :outType
      ), 0)`,
        'totalOut',
      )

      .where('transaction.shopId = :shopId', { shopId })
      .setParameters({
        inType: InventoryTransactionType.IN,
        outType: InventoryTransactionType.OUT,
      });

    if (start) {
      movementQuery.andWhere('transaction.createdAt >= :start', {
        start,
      });
    }

    if (endExclusive) {
      movementQuery.andWhere('transaction.createdAt < :endExclusive', {
        endExclusive,
      });
    }

    if (query.warehouseId) {
      movementQuery.andWhere('transaction.warehouseId = :warehouseId', {
        warehouseId: query.warehouseId,
      });
    }

    if (query.productId) {
      movementQuery.andWhere('transaction.productId = :productId', {
        productId: query.productId,
      });
    }

    if (query.productType) {
      movementQuery
        .innerJoin('transaction.product', 'product')
        .andWhere('product.productType = :productType', {
          productType: query.productType,
        });
    }

    const movements = await movementQuery
      .groupBy('transaction.warehouseId')
      .addGroupBy('transaction.productId')
      .addGroupBy('transaction.variantId')
      .addGroupBy('transaction.unitId')
      .getRawMany();

    // گردش بعد از پایان دوره
    const afterEndQuery = this.inventoryTransactionRepository
      .createQueryBuilder('transaction')
      .select('transaction.warehouseId', 'warehouseId')
      .addSelect('transaction.productId', 'productId')
      .addSelect('transaction.variantId', 'variantId')
      .addSelect('transaction.unitId', 'unitId')

      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :inType
            THEN transaction.quantity::numeric
          WHEN transaction.transactionType = :outType
            THEN -transaction.quantity::numeric
          ELSE 0
        END
      ), 0)`,
        'netAfterEnd',
      )

      .where('transaction.shopId = :shopId', { shopId })
      .andWhere('transaction.createdAt >= :endExclusive', {
        endExclusive: endExclusive ?? new Date(),
      })
      .setParameters({
        inType: InventoryTransactionType.IN,
        outType: InventoryTransactionType.OUT,
      });

    if (query.warehouseId) {
      afterEndQuery.andWhere('transaction.warehouseId = :warehouseId', {
        warehouseId: query.warehouseId,
      });
    }

    if (query.productId) {
      afterEndQuery.andWhere('transaction.productId = :productId', {
        productId: query.productId,
      });
    }

    if (query.productType) {
      afterEndQuery
        .innerJoin('transaction.product', 'product')
        .andWhere('product.productType = :productType', {
          productType: query.productType,
        });
    }

    const afterEnd = await afterEndQuery
      .groupBy('transaction.warehouseId')
      .addGroupBy('transaction.productId')
      .addGroupBy('transaction.variantId')
      .addGroupBy('transaction.unitId')
      .getRawMany();

    return {
      movements,
      afterEnd,
    };
  }

  private async getPeriodInventoryMovements(
    shopId: string,
    query: InventoryReportQueryDto,
  ) {
    const { start, endExclusive } = this.getDateRange(
      query.startDate,
      query.endDate,
    );

    const qb = this.inventoryTransactionRepository
      .createQueryBuilder('transaction')

      .innerJoin('transaction.product', 'product')
      .innerJoin('transaction.warehouse', 'warehouse')
      .innerJoin('transaction.unit', 'unit')
      .leftJoin('transaction.variant', 'variant')
      .leftJoin('variant.color', 'color')
      .leftJoin('variant.size', 'size')

      .select('transaction.productId', 'productId')
      .addSelect('transaction.variantId', 'variantId')
      .addSelect('transaction.warehouseId', 'warehouseId')
      .addSelect('transaction.unitId', 'unitId')

      .addSelect('product.name', 'productName')
      .addSelect('product.code', 'productCode')
      .addSelect('product.productType', 'productType')

      .addSelect('warehouse.name', 'warehouseName')
      .addSelect('warehouse.code', 'warehouseCode')

      .addSelect('unit.name', 'unitName')
      .addSelect('unit.symbol', 'unitSymbol')

      .addSelect('variant.code', 'variantCode')
      .addSelect('variant.fabricType', 'fabricType')
      .addSelect('variant.widthCm', 'widthCm')
      .addSelect('color.name', 'colorName')
      .addSelect('size.name', 'sizeName')

      // تمام ورودهای واقعی، شامل ورودهای تولید
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :inType
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'totalIn',
      )

      // تمام خروجی‌های واقعی
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :outType
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'totalOut',
      )

      // ورود از خرید
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :inType
          AND transaction.referenceType = :purchaseType
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'purchaseIn',
      )

      // ورود از تولید؛ فقط برای محاسبات داخلی گزارش
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :inType
          AND transaction.referenceType = :productionType
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'productionIn',
      )

      // مصرف مواد در تولید
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :outType
          AND transaction.referenceType = :productionType
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'productionOut',
      )

      // خروج از فروش
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :outType
          AND transaction.referenceType = :saleType
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'saleOut',
      )

      // ورود از تعدیلات انبار
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :inType
          AND transaction.referenceType = :adjustmentType
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'adjustmentIn',
      )

      // خروج از تعدیلات انبار
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :outType
          AND transaction.referenceType = :adjustmentType
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'adjustmentOut',
      )

      // ورودهای بدون نوع مرجع
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :inType
          AND transaction.referenceType IS NULL
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'unclassifiedIn',
      )

      // خروجی‌های بدون نوع مرجع
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :outType
          AND transaction.referenceType IS NULL
          THEN transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'unclassifiedOut',
      )

      .where('transaction.shopId = :shopId', { shopId })

      .setParameters({
        inType: InventoryTransactionType.IN,
        outType: InventoryTransactionType.OUT,
        purchaseType: InventoryReferenceType.PURCHASE,
        productionType: InventoryReferenceType.PRODUCTION,
        saleType: InventoryReferenceType.SALE,
        adjustmentType: InventoryReferenceType.ADJUSTMENT,
      });

    // شروع دوره
    if (start) {
      qb.andWhere('transaction.createdAt >= :start', {
        start,
      });
    }

    // پایان دوره
    if (endExclusive) {
      qb.andWhere('transaction.createdAt < :endExclusive', {
        endExclusive,
      });
    }

    // فیلتر انبار
    if (query.warehouseId) {
      qb.andWhere('transaction.warehouseId = :warehouseId', {
        warehouseId: query.warehouseId,
      });
    }

    // فیلتر محصول
    if (query.productId) {
      qb.andWhere('transaction.productId = :productId', {
        productId: query.productId,
      });
    }

    // فیلتر نوع محصول
    if (query.productType) {
      qb.andWhere('product.productType = :productType', {
        productType: query.productType,
      });
    }

    return qb
      .groupBy('transaction.productId')
      .addGroupBy('transaction.variantId')
      .addGroupBy('transaction.warehouseId')
      .addGroupBy('transaction.unitId')
      .addGroupBy('product.name')
      .addGroupBy('product.code')
      .addGroupBy('product.productType')
      .addGroupBy('warehouse.name')
      .addGroupBy('warehouse.code')
      .addGroupBy('unit.name')
      .addGroupBy('unit.symbol')
      .addGroupBy('variant.code')
      .addGroupBy('variant.fabricType')
      .addGroupBy('variant.widthCm')
      .addGroupBy('color.name')
      .addGroupBy('size.name')
      .getRawMany();
  }

  private async getInventoryMovementsAfterPeriod(
    shopId: string,
    query: InventoryReportQueryDto,
  ) {
    const { endExclusive } = this.getDateRange(query.startDate, query.endDate);

    if (!endExclusive) {
      return [];
    }

    const qb = this.inventoryTransactionRepository
      .createQueryBuilder('transaction')
      .innerJoin('transaction.product', 'product')
      .select('transaction.productId', 'productId')
      .addSelect('transaction.variantId', 'variantId')
      .addSelect('transaction.warehouseId', 'warehouseId')
      .addSelect('transaction.unitId', 'unitId')
      .addSelect(
        `COALESCE(SUM(
        CASE
          WHEN transaction.transactionType = :inType
          THEN transaction.quantity
          WHEN transaction.transactionType = :outType
          THEN -transaction.quantity
          ELSE 0
        END
      ), 0)`,
        'netAfterPeriod',
      )
      .where('transaction.shopId = :shopId', { shopId })
      .andWhere('transaction.createdAt >= :endExclusive', {
        endExclusive,
      })
      .setParameters({
        inType: InventoryTransactionType.IN,
        outType: InventoryTransactionType.OUT,
      });

    if (query.warehouseId) {
      qb.andWhere('transaction.warehouseId = :warehouseId', {
        warehouseId: query.warehouseId,
      });
    }

    if (query.productId) {
      qb.andWhere('transaction.productId = :productId', {
        productId: query.productId,
      });
    }

    if (query.productType) {
      qb.andWhere('product.productType = :productType', {
        productType: query.productType,
      });
    }

    qb.groupBy('transaction.productId')
      .addGroupBy('transaction.variantId')
      .addGroupBy('transaction.warehouseId')
      .addGroupBy('transaction.unitId');

    return qb.getRawMany();
  }

  
private async getOpeningInventoryMovements(
  shopId: string,
  query: InventoryReportQueryDto,
) {
  if (!query.startDate) {
    return [];
  }

  const { start } = this.getDateRange(
    query.startDate,
    query.startDate,
  );

  const qb = this.inventoryTransactionRepository
    .createQueryBuilder('transaction')

    .innerJoin('transaction.product', 'product')
    .innerJoin('transaction.warehouse', 'warehouse')
    .innerJoin('transaction.unit', 'unit')
    .leftJoin('transaction.variant', 'variant')
    .leftJoin('variant.color', 'color')
    .leftJoin('variant.size', 'size')

    .select('transaction.productId', 'productId')
    .addSelect('transaction.variantId', 'variantId')
    .addSelect('transaction.warehouseId', 'warehouseId')
    .addSelect('transaction.unitId', 'unitId')

    .addSelect('product.name', 'productName')
    .addSelect('product.code', 'productCode')
    .addSelect('product.productType', 'productType')

    .addSelect('warehouse.name', 'warehouseName')
    .addSelect('warehouse.code', 'warehouseCode')

    .addSelect('unit.name', 'unitName')
    .addSelect('unit.symbol', 'unitSymbol')

    .addSelect('variant.code', 'variantCode')
    .addSelect('variant.fabricType', 'fabricType')
    .addSelect('variant.widthCm', 'widthCm')
    .addSelect('color.name', 'colorName')
    .addSelect('size.name', 'sizeName')

    // موجودی افتتاحیه با درنظرگرفتن تمام ورودها و خروجی‌ها
    // شامل برگشت مواد تولیدی
    .addSelect(
      `COALESCE(
        SUM(
          CASE
            WHEN transaction.transactionType = :inType
              THEN transaction.quantity::numeric

            WHEN transaction.transactionType = :outType
              THEN -transaction.quantity::numeric

            ELSE 0
          END
        ),
        0
      )`,
      'openingStock',
    )

    .where('transaction.shopId = :shopId', { shopId })

    // فقط تراکنش‌های قبل از شروع دوره
    .andWhere('transaction.createdAt < :start', {
      start,
    })

    .setParameters({
      inType: InventoryTransactionType.IN,
      outType: InventoryTransactionType.OUT,
    });

  // فیلتر انبار
  if (query.warehouseId) {
    qb.andWhere('transaction.warehouseId = :warehouseId', {
      warehouseId: query.warehouseId,
    });
  }

  // فیلتر محصول
  if (query.productId) {
    qb.andWhere('transaction.productId = :productId', {
      productId: query.productId,
    });
  }

  // فیلتر نوع محصول
  if (query.productType) {
    qb.andWhere('product.productType = :productType', {
      productType: query.productType,
    });
  }

  return qb
    .groupBy('transaction.productId')
    .addGroupBy('transaction.variantId')
    .addGroupBy('transaction.warehouseId')
    .addGroupBy('transaction.unitId')

    .addGroupBy('product.name')
    .addGroupBy('product.code')
    .addGroupBy('product.productType')

    .addGroupBy('warehouse.name')
    .addGroupBy('warehouse.code')

    .addGroupBy('unit.name')
    .addGroupBy('unit.symbol')

    .addGroupBy('variant.code')
    .addGroupBy('variant.fabricType')
    .addGroupBy('variant.widthCm')

    .addGroupBy('color.name')
    .addGroupBy('size.name')

    .getRawMany();
}


  async getInventoryReport(
    userId: string,
    shopId: string,
    query: InventoryReportQueryDto,
  ) {
    // 1. بررسی دسترسی
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    // 2. دریافت موجودی فعلی
    const currentInventories = await this.getInventoryDetails(shopId, query);

    // 3. دریافت گردش دوره
    const periodMovements = await this.getPeriodInventoryMovements(
      shopId,
      query,
    );

    // 4. دریافت گردش بعد از پایان دوره
    const { afterEnd } = await this.getInventoryMovements(shopId, query);

    // 5. دریافت گردش قبل از شروع دوره
    const openingMovements = await this.getOpeningInventoryMovements(
      shopId,
      query,
    );

    // 6. ساخت کلید مشترک
    const getKey = (item: any) =>
      [
        String(item.productId),
        item.variantId == null ? 'null' : String(item.variantId),
        String(item.warehouseId),
        String(item.unitId),
      ].join('_');

    // 7. ساخت Mapها
    const inventoryMap = new Map<string, any>();
    const periodMap = new Map<string, any>();
    const afterEndMap = new Map<string, any>();
    const openingMap = new Map<string, number>();

    // موجودی فعلی
    for (const inventory of currentInventories) {
      inventoryMap.set(getKey(inventory), {
        ...inventory,
      });
    }

    // گردش ابتدای دوره
    for (const movement of openingMovements) {
      const key = getKey(movement);

      openingMap.set(key, this.toNumber(movement.openingStock));

      if (!inventoryMap.has(key)) {
        inventoryMap.set(key, {
          ...movement,
          inventoryId: null,
          currentQuantity: 0,
        });
      }
    }

    // گردش داخل دوره
    for (const movement of periodMovements) {
      const key = getKey(movement);

      periodMap.set(key, movement);

      if (!inventoryMap.has(key)) {
        inventoryMap.set(key, {
          ...movement,
          inventoryId: null,
          currentQuantity: 0,
        });
      }
    }

    // گردش بعد از پایان دوره
    for (const movement of afterEnd) {
      afterEndMap.set(getKey(movement), movement);
    }

    // 8. ساخت آیتم‌های گزارش
    const items = Array.from(inventoryMap.values()).map((inventory: any) => {
      const key = getKey(inventory);

      const period = periodMap.get(key);
      const afterPeriod = afterEndMap.get(key);

      const currentQuantity = this.toNumber(inventory.currentQuantity ?? 0);

      // تمام ورودهای واقعی، شامل production IN
      const actualTotalIn = this.toNumber(period?.totalIn ?? 0);

      // تمام خروجی‌های واقعی
      const totalOut = this.toNumber(period?.totalOut ?? 0);

      // ورودهای تولید که از گزارش نمایشی حذف می‌شوند
      const productionIn = this.toNumber(period?.productionIn ?? 0);

      // ورود قابل نمایش در گزارش
      const totalIn = actualTotalIn - productionIn;

      // گردش خالص بعد از پایان دوره
      // شامل تمام تراکنش‌ها، حتی production IN
      const netAfterPeriod = this.toNumber(afterPeriod?.netAfterEnd ?? 0);

      // موجودی پایان دوره
      const closingStock = query.endDate
        ? currentQuantity - netAfterPeriod
        : currentQuantity;

      // موجودی ابتدای دوره
      // برای محاسبه باید ورودهای واقعی را در نظر بگیریم
      const openingStock = query.startDate
        ? (openingMap.get(key) ?? 0)
        : closingStock - actualTotalIn + totalOut;

      return {
        inventoryId: inventory.inventoryId ?? null,

        product: {
          id: String(inventory.productId),
          name: inventory.productName,
          code: inventory.productCode,
          type: inventory.productType,
        },

        variant:
          inventory.variantId != null
            ? {
                id: String(inventory.variantId),
                code: inventory.variantCode,
                fabricType: inventory.fabricType,
                widthCm: inventory.widthCm,
                color: inventory.colorName,
                size: inventory.sizeName,
              }
            : null,

        warehouse: {
          id: String(inventory.warehouseId),
          name: inventory.warehouseName,
          code: inventory.warehouseCode,
        },

        unit: {
          id: String(inventory.unitId),
          name: inventory.unitName,
          symbol: inventory.unitSymbol,
        },

        openingStock,

        movements: {
          totalIn,
          totalOut,

          purchaseIn: this.toNumber(period?.purchaseIn ?? 0),

          productionOut: this.toNumber(period?.productionOut ?? 0),

          saleOut: this.toNumber(period?.saleOut ?? 0),

          adjustmentIn: this.toNumber(period?.adjustmentIn ?? 0),

          adjustmentOut: this.toNumber(period?.adjustmentOut ?? 0),

          unclassifiedIn: this.toNumber(period?.unclassifiedIn ?? 0),

          unclassifiedOut: this.toNumber(period?.unclassifiedOut ?? 0),
        },

        closingStock,
        currentStock: currentQuantity,
      };
    });

    // 9. ساخت خلاصه واحد
    const createUnitSummary = () => ({
      totalItems: 0,
      totalVariants: 0,

      openingStock: 0,

      totalIn: 0,
      totalOut: 0,

      purchaseIn: 0,

      productionOut: 0,

      saleOut: 0,

      adjustmentIn: 0,
      adjustmentOut: 0,

      unclassifiedIn: 0,
      unclassifiedOut: 0,

      closingStock: 0,
      currentStock: 0,
    });

    // 10. افزودن آیتم به خلاصه
    const addToSummary = (summary: any, item: any) => {
      summary.totalItems += 1;

      if (item.variant !== null) {
        summary.totalVariants += 1;
      }

      summary.openingStock += item.openingStock;

      summary.totalIn += item.movements.totalIn;
      summary.totalOut += item.movements.totalOut;

      summary.purchaseIn += item.movements.purchaseIn;

      summary.productionOut += item.movements.productionOut;

      summary.saleOut += item.movements.saleOut;

      summary.adjustmentIn += item.movements.adjustmentIn;
      summary.adjustmentOut += item.movements.adjustmentOut;

      summary.unclassifiedIn += item.movements.unclassifiedIn;
      summary.unclassifiedOut += item.movements.unclassifiedOut;

      summary.closingStock += item.closingStock;
      summary.currentStock += item.currentStock;
    };

    // 11. گروه‌بندی بر اساس انبار و محصول
    const warehouseMap = new Map<string, any>();

    for (const item of items) {
      const warehouseId = item.warehouse.id;
      const productId = item.product.id;
      const unitId = item.unit.id;

      if (!warehouseMap.has(warehouseId)) {
        warehouseMap.set(warehouseId, {
          warehouse: item.warehouse,
          totalProducts: 0,
          totalItems: 0,
          byUnit: {},
          productsMap: new Map<string, any>(),
        });
      }

      const warehouse = warehouseMap.get(warehouseId);

      if (!warehouse.productsMap.has(productId)) {
        warehouse.productsMap.set(productId, {
          product: item.product,
          totalItems: 0,
          totalVariants: 0,
          byUnit: {},
          items: [],
        });

        warehouse.totalProducts += 1;
      }

      const product = warehouse.productsMap.get(productId);

      if (!warehouse.byUnit[unitId]) {
        warehouse.byUnit[unitId] = {
          unit: item.unit,
          ...createUnitSummary(),
        };
      }

      if (!product.byUnit[unitId]) {
        product.byUnit[unitId] = {
          unit: item.unit,
          ...createUnitSummary(),
        };
      }

      addToSummary(warehouse.byUnit[unitId], item);
      addToSummary(product.byUnit[unitId], item);

      warehouse.totalItems += 1;
      product.totalItems += 1;

      if (item.variant !== null) {
        product.totalVariants += 1;
      }

      product.items.push(item);
    }

    // 12. تبدیل انبارها به آرایه
    const warehouses = Array.from(warehouseMap.values()).map(
      (warehouse: any) => ({
        warehouse: warehouse.warehouse,

        summary: {
          totalProducts: warehouse.totalProducts,
          totalItems: warehouse.totalItems,
          byUnit: Object.values(warehouse.byUnit),
        },

        products: Array.from(warehouse.productsMap.values()).map(
          (product: any) => ({
            product: product.product,

            summary: {
              totalItems: product.totalItems,
              totalVariants: product.totalVariants,
              byUnit: Object.values(product.byUnit),
            },

            items: product.items,
          }),
        ),
      }),
    );

    // 13. خلاصه کلی
    const globalUnitMap = new Map<string, any>();

    for (const item of items) {
      const unitId = item.unit.id;

      if (!globalUnitMap.has(unitId)) {
        globalUnitMap.set(unitId, {
          unit: item.unit,
          ...createUnitSummary(),
        });
      }

      addToSummary(globalUnitMap.get(unitId), item);
    }

    // 14. پاسخ نهایی
    return {
      success: true,

      message: 'گزارش موجودی با موفقیت دریافت شد.',

      filters: {
        startDate: query.startDate ?? null,
        endDate: query.endDate ?? null,

        warehouseId: query.warehouseId ?? null,
        productId: query.productId ?? null,
        productType: query.productType ?? null,
      },

      summary: {
        totalWarehouses: warehouses.length,

        totalProducts: new Set(items.map((item) => item.product.id)).size,

        totalItems: items.length,

        byUnit: Array.from(globalUnitMap.values()),
      },

      warehouses,
    };
  }
}
