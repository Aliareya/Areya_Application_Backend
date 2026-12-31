import { BadRequestException, Injectable } from '@nestjs/common';

import { DashboardQueryDto, DashboardPeriod } from './dto/dashboard-query.dto';
import { AccessControlService } from '../../common/access-control/access-control.service';
import { DataSource } from 'typeorm';
import { SalePayment } from '../sales/entities/sale-payment.entity';
import { SaleRefund } from '../sales/entities/sale-refund.entity';
import { SaleStatus } from '../sales/enums/sale-status.enum';
import { Sale } from '../sales/entities/sale.entity';
import { PurchasePayment } from '../purchases/entities/purchase-payment.entity';
import {
  Purchase,
  PurchaseStatus,
} from '../purchases/entities/purchase.entity';
import { Customer } from '../customers/entities/customer.entity';
import { Supplier } from '../suppliers/entities/supplier.entity';
import { InventoryTransactionType } from '../inventory/enums/inventory.enum';
import { InventoryTransaction } from '../inventory/entities/inventory-transaction.entity';
import { Inventory } from '../inventory/entities/inventory.entity';
import { Product } from '../products/entities/product.entity';
import { ProductType } from '../products/enums/product-type.enum';
import { ProductionDeliveryMaterial } from '../production/entities/production-delivery-material.entity';
import { ProductionDeliveryItem } from '../production/entities/production-delivery-item.entity';
import { ProductionDelivery } from '../production/entities/production-delivery.entity';

interface DashboardDateRange {
  startDate: string;
  endDate: string;
  startDateTime: string;
  endDateTimeExclusive: string;
}

@Injectable()
export class DashboardService {
  private readonly timeZone = 'Asia/Kabul';

  constructor(
    private readonly accessControlService: AccessControlService,
    private readonly dataSource: DataSource,
  ) {}

  async getDashboard(userId: string, shopId: string, query: DashboardQueryDto) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const range = this.getDateRange(query);

    // آمار فروش
    const sales = await this.getSalesStatistics(shopId, range);

    // آمار خرید
    const purchases = await this.getPurchasesStatistics(shopId, range);

    // آمار مالی
    const finance = this.getFinanceStatistics(sales, purchases);

    const customers = await this.getCustomersStatistics(shopId, range);
    const suppliers = await this.getSuppliersStatistics(shopId, range);
    const inventory = await this.getInventoryStatistics(shopId, range);
    const production = await this.getProductionStatistics(shopId, range);
    const [recentSales, recentPurchases] = await Promise.all([
      this.getRecentSales(shopId),
      this.getRecentPurchases(shopId),
    ]);

    const overview = this.getOverview({
      sales,
      purchases,
      finance,
      customers,
      suppliers,
      inventory,
      production,
    });

    return {
      success: true,
      message: 'اطلاعات داشبورد با موفقیت دریافت شد.',

      filters: {
        period: query.period ?? DashboardPeriod.TODAY,
        startDate: range.startDate,
        endDate: range.endDate,
        currency: 'AFN',
      },

      data: {
        overview,
        sales,
        purchases,
        finance,
        customers,
        suppliers,
        inventory,
        production,
        recentTransactions: {
          sales: recentSales,
          purchases: recentPurchases,
        },
      },
    };
  }

  private getFinanceStatistics(
    sales: {
      totalReceived: string;
      totalRefunded: string;
      receivables: string;
    },
    purchases: {
      totalPaid: string;
      payables: string;
    },
  ) {
    const salesReceived = BigInt(this.moneyToCents(sales.totalReceived));

    const salesRefunded = BigInt(this.moneyToCents(sales.totalRefunded));

    const purchasePayments = BigInt(this.moneyToCents(purchases.totalPaid));

    // مجموع درآمد نقدی
    const totalIncome = salesReceived;

    // مجموع خروج پول
    const totalExpenses = salesRefunded + purchasePayments;

    // جریان خالص نقدی
    const netCashFlow = totalIncome - totalExpenses;

    return {
      salesReceived: sales.totalReceived,

      salesRefunded: sales.totalRefunded,

      purchasePayments: purchases.totalPaid,

      totalIncome: this.centsToMoney(totalIncome),

      totalExpenses: this.centsToMoney(totalExpenses),

      netCashFlow: this.centsToMoney(netCashFlow),

      customerReceivables: sales.receivables,

      supplierPayables: purchases.payables,
    };
  }

  private getDateRange(query: DashboardQueryDto): DashboardDateRange {
    const period = query.period ?? DashboardPeriod.TODAY;

    let start: string;
    let end: string;

    if (period === DashboardPeriod.CUSTOM) {
      if (!query.startDate || !query.endDate) {
        throw new BadRequestException(
          'برای بازه سفارشی، تاریخ شروع و پایان الزامی است.',
        );
      }

      if (
        !this.isValidDate(query.startDate) ||
        !this.isValidDate(query.endDate)
      ) {
        throw new BadRequestException('تاریخ شروع یا پایان معتبر نیست.');
      }

      if (query.startDate > query.endDate) {
        throw new BadRequestException(
          'تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد.',
        );
      }

      start = query.startDate;
      end = query.endDate;
    } else {
      const today = this.getTodayInKabul();

      const [year, month, day] = today.split('-').map(Number);

      const current = new Date(Date.UTC(year, month - 1, day));

      let startDate = new Date(current);
      let endDate = new Date(current);

      switch (period) {
        case DashboardPeriod.TODAY:
          break;

        case DashboardPeriod.WEEK: {
          // شروع هفته: دوشنبه
          const dayOfWeek = current.getUTCDay();
          const daysSinceMonday = (dayOfWeek + 6) % 7;

          startDate.setUTCDate(current.getUTCDate() - daysSinceMonday);
          break;
        }

        case DashboardPeriod.MONTH:
          startDate = new Date(Date.UTC(year, month - 1, 1));
          break;

        case DashboardPeriod.YEAR:
          startDate = new Date(Date.UTC(year, 0, 1));
          break;

        default:
          throw new BadRequestException('بازه زمانی انتخاب‌شده معتبر نیست.');
      }

      start = this.formatDate(startDate);
      end = this.formatDate(endDate);
    }

    return {
      startDate: start,
      endDate: end,

      // افغانستان در حال حاضر UTC+04:30 است.
      startDateTime: `${start}T00:00:00+04:30`,
      endDateTimeExclusive: `${this.addDays(end, 1)}T00:00:00+04:30`,
    };
  }

  private async getSalesStatistics(shopId: string, range: DashboardDateRange) {
    // 1. آمار فاکتورهای فروش
    const salesSummary = await this.dataSource
      .getRepository(Sale)
      .createQueryBuilder('sale')
      .select('COUNT(sale.id)', 'invoiceCount')
      .addSelect('COALESCE(SUM(sale.totalAmount), 0)', 'grossSales')
      .addSelect('COALESCE(SUM(sale.paidAmount), 0)', 'recordedPaidAmount')
      .addSelect('COALESCE(SUM(sale.dueAmount), 0)', 'receivables')
      .addSelect('COALESCE(AVG(sale.totalAmount), 0)', 'averageSale')
      .where('sale.shopId = :shopId', { shopId })
      .andWhere('sale.status = :status', {
        status: SaleStatus.COMPLETED,
      })
      .andWhere('sale.saleDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('sale.saleDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    // 2. مجموع پرداخت‌های دریافت‌شده در بازه
    const paymentsSummary = await this.dataSource
      .getRepository(SalePayment)
      .createQueryBuilder('payment')
      .innerJoin('payment.sale', 'sale')
      .select('COALESCE(SUM(payment.amount), 0)', 'totalReceived')
      .addSelect('COUNT(payment.id)', 'paymentCount')
      .where('sale.shopId = :shopId', { shopId })
      .andWhere('payment.paymentDate >= :startDateTime', {
        startDateTime: range.startDateTime,
      })
      .andWhere('payment.paymentDate < :endDateTime', {
        endDateTime: range.endDateTimeExclusive,
      })
      .getRawOne();

    // 3. مجموع بازپرداخت‌ها در بازه
    const refundsSummary = await this.dataSource
      .getRepository(SaleRefund)
      .createQueryBuilder('refund')
      .innerJoin('refund.sale', 'sale')
      .select('COALESCE(SUM(refund.amount), 0)', 'totalRefunded')
      .addSelect('COUNT(refund.id)', 'refundCount')
      .where('sale.shopId = :shopId', { shopId })
      .andWhere('refund.refundDate >= :startDateTime', {
        startDateTime: range.startDateTime,
      })
      .andWhere('refund.refundDate < :endDateTime', {
        endDateTime: range.endDateTimeExclusive,
      })
      .getRawOne();

    const totalReceived = String(paymentsSummary?.totalReceived ?? '0');

    const totalRefunded = String(refundsSummary?.totalRefunded ?? '0');

    // محاسبه دریافت خالص با دقت دو رقم اعشاری
    const netReceived =
      BigInt(this.moneyToCents(totalReceived)) -
      BigInt(this.moneyToCents(totalRefunded));

    return {
      invoiceCount: Number(salesSummary?.invoiceCount ?? 0),

      grossSales: String(salesSummary?.grossSales ?? '0'),

      averageSale: String(salesSummary?.averageSale ?? '0'),

      recordedPaidAmount: String(salesSummary?.recordedPaidAmount ?? '0'),

      receivables: String(salesSummary?.receivables ?? '0'),

      paymentCount: Number(paymentsSummary?.paymentCount ?? 0),

      totalReceived,

      refundCount: Number(refundsSummary?.refundCount ?? 0),

      totalRefunded,

      netReceived: this.centsToMoney(netReceived),
    };
  }

  private moneyToCents(value: string): string {
    const normalized = String(value);

    const [integerPart, decimalPart = ''] = normalized.split('.');

    const cents = decimalPart.padEnd(2, '0').slice(0, 2);

    return (BigInt(integerPart) * 100n + BigInt(cents || '0')).toString();
  }

  private centsToMoney(value: bigint): string {
    const sign = value < 0n ? '-' : '';

    const absoluteValue = value < 0n ? -value : value;

    const integerPart = absoluteValue / 100n;

    const decimalPart = String(absoluteValue % 100n).padStart(2, '0');

    return `${sign}${integerPart}.${decimalPart}`;
  }

  private getTodayInKabul(): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: this.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const values: Record<string, string> = {};

    for (const part of parts) {
      values[part.type] = part.value;
    }

    return `${values.year}-${values.month}-${values.day}`;
  }

  private isValidDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }

  private formatDate(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private addDays(value: string, days: number): string {
    const date = new Date(`${value}T00:00:00Z`);

    date.setUTCDate(date.getUTCDate() + days);

    return this.formatDate(date);
  }

  private async getPurchasesStatistics(
    shopId: string,
    range: DashboardDateRange,
  ) {
    // 1. مجموع خریدهای تکمیل‌شده در بازه انتخاب‌شده
    const purchasesSummary = await this.dataSource
      .getRepository(Purchase)
      .createQueryBuilder('purchase')
      .select('COUNT(purchase.id)', 'invoiceCount')
      .addSelect('COALESCE(SUM(purchase.totalAmount), 0)', 'totalPurchases')
      .addSelect('COALESCE(AVG(purchase.totalAmount), 0)', 'averagePurchase')
      .where('purchase.shopId = :shopId', { shopId })
      .andWhere('purchase.status = :status', {
        status: PurchaseStatus.COMPLETED,
      })
      .andWhere('purchase.purchaseDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('purchase.purchaseDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    // 2. مجموع پرداخت‌های مربوط به فاکتورهای خرید همین بازه
    // تاریخ خود فاکتور ملاک است، نه تاریخ پرداخت.
    const recordedPaymentsSummary = await this.dataSource
      .getRepository(PurchasePayment)
      .createQueryBuilder('payment')
      .innerJoin('payment.purchase', 'purchase')
      .select('COALESCE(SUM(payment.amount), 0)', 'recordedPaidAmount')
      .where('purchase.shopId = :shopId', { shopId })
      .andWhere('purchase.status = :status', {
        status: PurchaseStatus.COMPLETED,
      })
      .andWhere('purchase.purchaseDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('purchase.purchaseDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    // 3. مجموع پرداخت‌هایی که واقعاً در همین بازه انجام شده‌اند
    // این پرداخت‌ها می‌توانند مربوط به فاکتورهای ماه‌های قبلی باشند.
    const periodPaymentsSummary = await this.dataSource
      .getRepository(PurchasePayment)
      .createQueryBuilder('payment')
      .innerJoin('payment.purchase', 'purchase')
      .select('COALESCE(SUM(payment.amount), 0)', 'totalPaid')
      .addSelect('COUNT(payment.id)', 'paymentCount')
      .where('purchase.shopId = :shopId', { shopId })
      .andWhere('purchase.status = :status', {
        status: PurchaseStatus.COMPLETED,
      })
      .andWhere('payment.paymentDate >= :startDateTime', {
        startDateTime: range.startDateTime,
      })
      .andWhere('payment.paymentDate < :endDateTime', {
        endDateTime: range.endDateTimeExclusive,
      })
      .getRawOne();

    // 4. تبدیل مبالغ به عدد صحیح برای محاسبات دقیق
    const totalPurchases = String(purchasesSummary?.totalPurchases ?? '0');

    const recordedPaidAmount = String(
      recordedPaymentsSummary?.recordedPaidAmount ?? '0',
    );

    const totalPaid = String(periodPaymentsSummary?.totalPaid ?? '0');

    // 5. محاسبه بدهی خریدهای همین بازه
    const payables =
      BigInt(this.moneyToCents(totalPurchases)) -
      BigInt(this.moneyToCents(recordedPaidAmount));

    return {
      invoiceCount: Number(purchasesSummary?.invoiceCount ?? 0),

      totalPurchases,

      averagePurchase: String(purchasesSummary?.averagePurchase ?? '0'),

      recordedPaidAmount,

      payables: this.centsToMoney(payables),

      paymentCount: Number(periodPaymentsSummary?.paymentCount ?? 0),

      totalPaid,
    };
  }

  private async getCustomersStatistics(
    shopId: string,
    range: DashboardDateRange,
  ) {
    const customerRepository = this.dataSource.getRepository(Customer);

    const saleRepository = this.dataSource.getRepository(Sale);

    // 1. مجموع مشتریان و مشتریان فعال و غیرفعال
    const customersSummary = await customerRepository
      .createQueryBuilder('customer')
      .select('COUNT(customer.id)', 'totalCustomers')
      .addSelect(
        `COUNT(customer.id) FILTER (
        WHERE customer.isActive = true
      )`,
        'activeCustomers',
      )
      .addSelect(
        `COUNT(customer.id) FILTER (
        WHERE customer.isActive = false
      )`,
        'inactiveCustomers',
      )
      .addSelect(
        `COUNT(customer.id) FILTER (
        WHERE customer.createdAt >= :startDateTime
        AND customer.createdAt < :endDateTime
      )`,
        'newCustomers',
      )
      .where('customer.shopId = :shopId', { shopId })
      .setParameters({
        startDateTime: range.startDateTime,
        endDateTime: range.endDateTimeExclusive,
      })
      .getRawOne();

    // 2. مشتریانی که در بازه انتخاب‌شده خرید داشته‌اند
    const purchasingCustomersSummary = await saleRepository
      .createQueryBuilder('sale')
      .select('COUNT(DISTINCT sale.customerId)', 'customersWithPurchases')
      .where('sale.shopId = :shopId', { shopId })
      .andWhere('sale.status = :status', {
        status: SaleStatus.COMPLETED,
      })
      .andWhere('sale.customerId IS NOT NULL')
      .andWhere('sale.saleDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('sale.saleDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    // 3. مجموع طلب از مشتریان بابت فروش‌های همین بازه
    const receivablesSummary = await saleRepository
      .createQueryBuilder('sale')
      .select('COALESCE(SUM(sale.dueAmount), 0)', 'customerReceivables')
      .where('sale.shopId = :shopId', { shopId })
      .andWhere('sale.status = :status', {
        status: SaleStatus.COMPLETED,
      })
      .andWhere('sale.customerId IS NOT NULL')
      .andWhere('sale.saleDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('sale.saleDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    const totalCustomers = Number(customersSummary?.totalCustomers ?? 0);

    const activeCustomers = Number(customersSummary?.activeCustomers ?? 0);

    const inactiveCustomers = Number(customersSummary?.inactiveCustomers ?? 0);

    const newCustomers = Number(customersSummary?.newCustomers ?? 0);

    const customersWithPurchases = Number(
      purchasingCustomersSummary?.customersWithPurchases ?? 0,
    );

    const customerReceivables = String(
      receivablesSummary?.customerReceivables ?? '0',
    );

    return {
      totalCustomers,
      activeCustomers,
      inactiveCustomers,
      newCustomers,
      customersWithPurchases,

      customersWithoutPurchases: totalCustomers - customersWithPurchases,

      customerReceivables,
    };
  }

  private async getSuppliersStatistics(
    shopId: string,
    range: DashboardDateRange,
  ) {
    const supplierRepository = this.dataSource.getRepository(Supplier);

    const purchaseRepository = this.dataSource.getRepository(Purchase);

    const paymentRepository = this.dataSource.getRepository(PurchasePayment);

    // 1. مجموع، فعال، غیرفعال و تأمین‌کنندگان جدید
    const suppliersSummary = await supplierRepository
      .createQueryBuilder('supplier')
      .select('COUNT(supplier.id)', 'totalSuppliers')
      .addSelect(
        `COUNT(supplier.id) FILTER (
        WHERE supplier.isActive = true
      )`,
        'activeSuppliers',
      )
      .addSelect(
        `COUNT(supplier.id) FILTER (
        WHERE supplier.isActive = false
      )`,
        'inactiveSuppliers',
      )
      .addSelect(
        `COUNT(supplier.id) FILTER (
        WHERE supplier.createdAt >= :startDateTime
        AND supplier.createdAt < :endDateTime
      )`,
        'newSuppliers',
      )
      .where('supplier.shopId = :shopId', { shopId })
      .setParameters({
        startDateTime: range.startDateTime,
        endDateTime: range.endDateTimeExclusive,
      })
      .getRawOne();

    // 2. تعداد تأمین‌کنندگانی که در این دوره خرید از آن‌ها انجام شده
    const suppliersWithPurchasesSummary = await purchaseRepository
      .createQueryBuilder('purchase')
      .select('COUNT(DISTINCT purchase.supplierId)', 'suppliersWithPurchases')
      .where('purchase.shopId = :shopId', { shopId })
      .andWhere('purchase.status = :status', {
        status: PurchaseStatus.COMPLETED,
      })
      .andWhere('purchase.supplierId IS NOT NULL')
      .andWhere('purchase.purchaseDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('purchase.purchaseDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    // 3. مجموع مبلغ خریدهای دارای تأمین‌کننده در این دوره
    const supplierPurchasesSummary = await purchaseRepository
      .createQueryBuilder('purchase')
      .select('COALESCE(SUM(purchase.totalAmount), 0)', 'totalPurchases')
      .where('purchase.shopId = :shopId', { shopId })
      .andWhere('purchase.status = :status', {
        status: PurchaseStatus.COMPLETED,
      })
      .andWhere('purchase.supplierId IS NOT NULL')
      .andWhere('purchase.purchaseDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('purchase.purchaseDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    // 4. مجموع پرداخت‌های مربوط به همان خریدها
    const supplierPaymentsSummary = await paymentRepository
      .createQueryBuilder('payment')
      .innerJoin('payment.purchase', 'purchase')
      .select('COALESCE(SUM(payment.amount), 0)', 'recordedPaidAmount')
      .where('purchase.shopId = :shopId', { shopId })
      .andWhere('purchase.status = :status', {
        status: PurchaseStatus.COMPLETED,
      })
      .andWhere('purchase.supplierId IS NOT NULL')
      .andWhere('purchase.purchaseDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('purchase.purchaseDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    const totalSuppliers = Number(suppliersSummary?.totalSuppliers ?? 0);

    const activeSuppliers = Number(suppliersSummary?.activeSuppliers ?? 0);

    const inactiveSuppliers = Number(suppliersSummary?.inactiveSuppliers ?? 0);

    const newSuppliers = Number(suppliersSummary?.newSuppliers ?? 0);

    const suppliersWithPurchases = Number(
      suppliersWithPurchasesSummary?.suppliersWithPurchases ?? 0,
    );

    const totalPurchases = String(
      supplierPurchasesSummary?.totalPurchases ?? '0',
    );

    const recordedPaidAmount = String(
      supplierPaymentsSummary?.recordedPaidAmount ?? '0',
    );

    const supplierPayables =
      BigInt(this.moneyToCents(totalPurchases)) -
      BigInt(this.moneyToCents(recordedPaidAmount));

    return {
      totalSuppliers,
      activeSuppliers,
      inactiveSuppliers,
      newSuppliers,
      suppliersWithPurchases,

      suppliersWithoutPurchases: totalSuppliers - suppliersWithPurchases,

      supplierPayables: this.centsToMoney(supplierPayables),
    };
  }

  private async getInventoryStatistics(
    shopId: string,
    range: DashboardDateRange,
  ) {
    // فقط محصولاتی که مدیریت موجودی دارند
    const stockableTypes = [
      ProductType.FABRIC,
      ProductType.TRIM,
      ProductType.FINISHED_CLOTHING,
    ];

    // -----------------------------------------
    // 1. موجودی فعلی به تفکیک نوع محصول و واحد
    // -----------------------------------------

    const currentStockRows = await this.dataSource
      .getRepository(Inventory)
      .createQueryBuilder('inventory')
      .innerJoin('inventory.product', 'product')
      .innerJoin('inventory.unit', 'unit')
      .select('product.productType', 'productType')
      .addSelect('unit.symbol', 'unit')
      .addSelect('COUNT(DISTINCT product.id)', 'productCount')
      .addSelect('COUNT(inventory.id)', 'stockItemCount')
      .addSelect('COALESCE(SUM(inventory.quantity), 0)', 'totalQuantity')
      .where('inventory.shopId = :shopId', { shopId })
      .andWhere('product.productType IN (:...stockableTypes)', {
        stockableTypes,
      })
      .groupBy('product.productType')
      .addGroupBy('unit.symbol')
      .orderBy('product.productType', 'ASC')
      .addOrderBy('unit.symbol', 'ASC')
      .getRawMany();

    // -----------------------------------------
    // 2. تعداد محصولات دارای موجودی و بدون موجودی
    // -----------------------------------------

    const productStockRows = await this.dataSource
      .getRepository(Product)
      .createQueryBuilder('product')
      .leftJoin(
        Inventory,
        'inventory',
        `
      inventory.product_id = product.id
      AND inventory.shop_id = product.shop_id
    `,
      )
      .select('product.id', 'productId')
      .addSelect('COALESCE(SUM(inventory.quantity), 0)', 'totalQuantity')
      .where('product.shop_id = :shopId', { shopId })
      .andWhere('product.is_active = :isActive', { isActive: true })
      .andWhere('product.product_type IN (:...stockableTypes)', {
        stockableTypes,
      })
      .groupBy('product.id')
      .getRawMany();

    const totalProducts = productStockRows.length;

    const productsWithStock = productStockRows.filter(
      (row) => Number(row.totalQuantity) > 0,
    ).length;

    const productsWithoutStock = totalProducts - productsWithStock;

    // -----------------------------------------
    // 3. گردش موجودی در بازه انتخاب‌شده
    // -----------------------------------------

    const movementRows = await this.dataSource
      .getRepository(InventoryTransaction)
      .createQueryBuilder('transaction')
      .innerJoin('transaction.product', 'product')
      .innerJoin('transaction.unit', 'unit')
      .select('product.productType', 'productType')
      .addSelect('unit.symbol', 'unit')
      .addSelect(
        `
        COALESCE(
          SUM(
            CASE
              WHEN transaction.transactionType = :inType
              THEN transaction.quantity
              ELSE 0
            END
          ), 0
        )
      `,
        'totalIn',
      )
      .addSelect(
        `
        COALESCE(
          SUM(
            CASE
              WHEN transaction.transactionType = :outType
              THEN transaction.quantity
              ELSE 0
            END
          ), 0
        )
      `,
        'totalOut',
      )
      .addSelect('COUNT(transaction.id)', 'transactionCount')
      .where('transaction.shopId = :shopId', { shopId })
      .andWhere('product.productType IN (:...stockableTypes)', {
        stockableTypes,
      })
      .andWhere('transaction.createdAt >= :startDateTime', {
        startDateTime: range.startDateTime,
      })
      .andWhere('transaction.createdAt < :endDateTime', {
        endDateTime: range.endDateTimeExclusive,
      })
      .setParameters({
        inType: InventoryTransactionType.IN,
        outType: InventoryTransactionType.OUT,
      })
      .groupBy('product.productType')
      .addGroupBy('unit.symbol')
      .orderBy('product.productType', 'ASC')
      .addOrderBy('unit.symbol', 'ASC')
      .getRawMany();

    // -----------------------------------------
    // 4. آماده‌سازی پاسخ
    // -----------------------------------------

    return {
      summary: {
        totalProducts,
        productsWithStock,
        productsWithoutStock,
      },

      currentStock: currentStockRows.map((row) => ({
        productType: row.productType,
        unit: row.unit,
        productCount: Number(row.productCount),
        stockItemCount: Number(row.stockItemCount),
        totalQuantity: String(row.totalQuantity),
      })),

      movements: movementRows.map((row) => ({
        productType: row.productType,
        unit: row.unit,
        totalIn: String(row.totalIn),
        totalOut: String(row.totalOut),
        transactionCount: Number(row.transactionCount),
      })),
    };
  }

  private async getProductionStatistics(
    shopId: string,
    range: DashboardDateRange,
  ) {
    // =========================================
    // 1. آمار اسناد تولید تأییدشده
    // =========================================

    const deliveryStats = await this.dataSource
      .getRepository(ProductionDelivery)
      .createQueryBuilder('delivery')
      .select('COUNT(delivery.id)', 'deliveryCount')
      .where('delivery.shopId = :shopId', { shopId })
      .andWhere('delivery.isApproved = :isApproved', {
        isApproved: true,
      })
      .andWhere('delivery.deliveryDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('delivery.deliveryDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    // =========================================
    // 2. آمار لباس‌های تولیدشده
    // =========================================

    const itemStats = await this.dataSource
      .getRepository(ProductionDeliveryItem)
      .createQueryBuilder('item')
      .innerJoin('item.delivery', 'delivery')
      .innerJoin('item.product', 'product')
      .select('COUNT(item.id)', 'itemCount')
      .addSelect('COUNT(DISTINCT item.productId)', 'productCount')
      .addSelect('COUNT(DISTINCT item.variantId)', 'variantCount')
      .addSelect('COALESCE(SUM(item.quantity), 0)', 'totalQuantity')
      .where('delivery.shopId = :shopId', { shopId })
      .andWhere('delivery.isApproved = :isApproved', {
        isApproved: true,
      })
      .andWhere('delivery.deliveryDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('delivery.deliveryDate <= :endDate', {
        endDate: range.endDate,
      })
      .getRawOne();

    // =========================================
    // 3. تفکیک لباس‌های تولیدشده بر اساس محصول
    // =========================================

    const productRows = await this.dataSource
      .getRepository(ProductionDeliveryItem)
      .createQueryBuilder('item')
      .innerJoin('item.delivery', 'delivery')
      .innerJoin('item.product', 'product')
      .select('item.productId', 'productId')
      .addSelect('product.name', 'productName')
      .addSelect('COUNT(item.id)', 'itemCount')
      .addSelect('COUNT(DISTINCT item.variantId)', 'variantCount')
      .addSelect('COALESCE(SUM(item.quantity), 0)', 'totalQuantity')
      .where('delivery.shopId = :shopId', { shopId })
      .andWhere('delivery.isApproved = :isApproved', {
        isApproved: true,
      })
      .andWhere('delivery.deliveryDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('delivery.deliveryDate <= :endDate', {
        endDate: range.endDate,
      })
      .groupBy('item.productId')
      .addGroupBy('product.name')
      .orderBy('SUM(item.quantity)', 'DESC')
      .getRawMany();

    // =========================================
    // 4. آمار مواد مصرف‌شده
    // =========================================

    const materialRows = await this.dataSource
      .getRepository(ProductionDeliveryMaterial)
      .createQueryBuilder('material')
      .innerJoin('material.deliveryItem', 'item')
      .innerJoin('item.delivery', 'delivery')
      .innerJoin('material.product', 'product')
      .innerJoin('material.unit', 'unit')
      .select('product.productType', 'productType')
      .addSelect('unit.symbol', 'unit')
      .addSelect('COUNT(material.id)', 'materialCount')
      .addSelect('COUNT(DISTINCT material.productId)', 'productCount')
      .addSelect('COALESCE(SUM(material.quantity), 0)', 'totalQuantity')
      .where('delivery.shopId = :shopId', { shopId })
      .andWhere('delivery.isApproved = :isApproved', {
        isApproved: true,
      })
      .andWhere('delivery.deliveryDate >= :startDate', {
        startDate: range.startDate,
      })
      .andWhere('delivery.deliveryDate <= :endDate', {
        endDate: range.endDate,
      })
      .groupBy('product.productType')
      .addGroupBy('unit.symbol')
      .orderBy('product.productType', 'ASC')
      .addOrderBy('unit.symbol', 'ASC')
      .getRawMany();

    // =========================================
    // 5. خروجی نهایی
    // =========================================

    return {
      summary: {
        deliveryCount: Number(deliveryStats?.deliveryCount ?? 0),

        itemCount: Number(itemStats?.itemCount ?? 0),

        productCount: Number(itemStats?.productCount ?? 0),

        variantCount: Number(itemStats?.variantCount ?? 0),

        totalProducedQuantity: String(itemStats?.totalQuantity ?? '0'),
      },

      products: productRows.map((row) => ({
        productId: String(row.productId),
        productName: row.productName,
        itemCount: Number(row.itemCount),
        variantCount: Number(row.variantCount),
        totalQuantity: String(row.totalQuantity),
      })),

      materials: materialRows.map((row) => ({
        productType: row.productType,
        unit: row.unit,
        materialCount: Number(row.materialCount),
        productCount: Number(row.productCount),
        totalQuantity: String(row.totalQuantity),
      })),
    };
  }

  private async getRecentSales(shopId: string) {
    const saleRepository = this.dataSource.getRepository(Sale);

    const sales = await saleRepository
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.customer', 'customer')
      .where('sale.shopId = :shopId', { shopId })
      .orderBy('sale.saleDate', 'DESC')
      .addOrderBy('sale.createdAt', 'DESC')
      .take(5)
      .getMany();

    return sales.map((sale) => ({
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      customerId: sale.customerId,
      customerName: sale.customer?.name ?? 'مشتری نقدی',
      saleDate: sale.saleDate,
      totalAmount: sale.totalAmount,
      paidAmount: sale.paidAmount,
      dueAmount: sale.dueAmount,
      status: sale.status,
      createdAt: sale.createdAt,
    }));
  }

  private async getRecentPurchases(shopId: string) {
    const purchaseRepository = this.dataSource.getRepository(Purchase);

    const purchases = await purchaseRepository
      .createQueryBuilder('purchase')
      .leftJoinAndSelect('purchase.supplier', 'supplier')
      .where('purchase.shopId = :shopId', { shopId })
      .orderBy('purchase.purchaseDate', 'DESC')
      .addOrderBy('purchase.createdAt', 'DESC')
      .take(5)
      .getMany();

    return purchases.map((purchase) => ({
      id: purchase.id,
      purchaseNumber: purchase.purchaseNumber,
      supplierInvoiceNumber: purchase.supplierInvoiceNumber,
      supplierId: purchase.supplierId,
      supplierName: purchase.supplier?.name ?? 'نامشخص',
      purchaseType: purchase.purchaseType,
      purchaseDate: purchase.purchaseDate,
      totalAmount: purchase.totalAmount,
      status: purchase.status,
      createdAt: purchase.createdAt,
    }));
  }

  private getOverview(data: {
    sales: any;
    purchases: any;
    finance: any;
    customers: any;
    suppliers: any;
    inventory: any;
    production: any;
  }) {
    const {
      sales,
      purchases,
      finance,
      customers,
      suppliers,
      inventory,
      production,
    } = data;

    return {
      financial: {
        grossSales: sales.grossSales,
        totalPurchases: purchases.totalPurchases,

        totalIncome: finance.totalIncome,
        totalExpenses: finance.totalExpenses,
        netCashFlow: finance.netCashFlow,

        customerReceivables: finance.customerReceivables,
        supplierPayables: finance.supplierPayables,

        netReceived: sales.netReceived,
        totalPaidForPurchases: purchases.totalPaid,
      },

      sales: {
        invoiceCount: sales.invoiceCount,
        averageSale: sales.averageSale,
      },

      purchases: {
        invoiceCount: purchases.invoiceCount,
        averagePurchase: purchases.averagePurchase,
      },

      customers: {
        total: customers.totalCustomers,
        active: customers.activeCustomers,
        inactive: customers.inactiveCustomers,
        new: customers.newCustomers,
      },

      suppliers: {
        total: suppliers.totalSuppliers,
        active: suppliers.activeSuppliers,
        inactive: suppliers.inactiveSuppliers,
        new: suppliers.newSuppliers,
      },

      inventory: {
        totalProducts: inventory.summary.totalProducts,
        productsWithStock: inventory.summary.productsWithStock,
        productsWithoutStock: inventory.summary.productsWithoutStock,
        currentStock: inventory.currentStock,
      },

      production: {
        deliveryCount: production.summary.deliveryCount,
        totalProducedQuantity: production.summary.totalProducedQuantity,
      },
    };
  }
}
