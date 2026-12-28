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
}
