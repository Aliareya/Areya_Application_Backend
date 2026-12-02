import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'crypto';

import { Purchase, PurchaseStatus } from './entities/purchase.entity';
import {
  PurchasePayment,
  PurchasePaymentMethod,
} from './entities/purchase-payment.entity';
import { PurchaseItem } from './entities/purchase-item.entity';

import { Warehouse } from '../warehouses/entities/warehouse.entity';
import { WarehouseType } from '../warehouses/enums/warehouse-type.enum';

import { Supplier } from '../suppliers/entities/supplier.entity';

import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { ProductType } from '../products/enums/product-type.enum';

import { Unit, UnitCategory } from '../units/entities/unit.entity';

import { AccessControlService } from '../../common/access-control/access-control.service';

import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { UpdatePurchaseDto } from './dto/update-purchase.dto';
import { CreatePurchasePaymentDto } from './dto/create-purchase-payment.dto';
import { InventoryReferenceType } from '../inventory/enums/inventory.enum';
import { InventoryService } from '../inventory/inventory.service';
import { UpdatePurchasePaymentDto } from './dto/update-purchase-payment.dto';

@Injectable()
export class PurchasesService {
  constructor(
    private readonly dataSource: DataSource,

    @InjectRepository(Purchase)
    private readonly purchaseRepository: Repository<Purchase>,

    private readonly accessControlService: AccessControlService,
    private readonly inventoryService: InventoryService,
  ) {}

  async create(
    userId: string,
    shopId: string,
    createPurchaseDto: CreatePurchaseDto,
  ) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const {
      warehouseId,
      supplierId,
      supplierInvoiceNumber,
      purchaseDate,
      notes,
      items,
      initialPayment,
    } = createPurchaseDto;

    this.validateUniquePurchaseItems(items);

    return this.dataSource.transaction(async (manager) => {
      const warehouseRepository = manager.getRepository(Warehouse);
      const supplierRepository = manager.getRepository(Supplier);
      const productRepository = manager.getRepository(Product);
      const variantRepository = manager.getRepository(ProductVariant);
      const unitRepository = manager.getRepository(Unit);
      const purchaseRepository = manager.getRepository(Purchase);
      const purchaseItemRepository = manager.getRepository(PurchaseItem);
      const paymentRepository = manager.getRepository(PurchasePayment);

      // 2. بررسی انبار
      const warehouse = await warehouseRepository.findOne({
        where: {
          id: warehouseId,
          shopId,
          isActive: true,
        },
      });

      if (!warehouse) {
        throw new NotFoundException('انبار مورد نظر پیدا نشد یا غیرفعال است.');
      }

      // 3. بررسی تأمین‌کننده
      const supplier = await supplierRepository.findOne({
        where: {
          id: supplierId,
          shopId,
          isActive: true,
        },
      });

      if (!supplier) {
        throw new NotFoundException(
          'تأمین‌کننده مورد نظر پیدا نشد یا غیرفعال است.',
        );
      }

      // 4. بررسی اقلام و محاسبه مجموع خرید
      let totalAmountInCents = 0n;

      const preparedItems: {
        product: Product;
        variant: ProductVariant | null;
        unit: Unit;
        quantity: string;
        unitPrice: string;
        totalPrice: string;
        notes: string | null;
      }[] = [];

      for (const item of items) {
        // بررسی مقدار و قیمت
        const quantityMilli = this.toScaledInteger(item.quantity, 3);
        const unitPriceCents = this.toScaledInteger(item.unitPrice, 2);

        if (quantityMilli <= 0n) {
          throw new BadRequestException(
            'مقدار هر قلم خرید باید بیشتر از صفر باشد.',
          );
        }

        if (unitPriceCents < 0n) {
          throw new BadRequestException('قیمت واحد نمی‌تواند منفی باشد.');
        }

        // محاسبه قیمت کل قلم با گرد کردن تا دو رقم اعشار
        const lineTotalCents = (quantityMilli * unitPriceCents + 500n) / 1000n;

        totalAmountInCents += lineTotalCents;

        // بررسی محصول
        const product = await productRepository.findOne({
          where: {
            id: item.productId,
            shopId,
            isActive: true,
          },
          relations: {
            baseUnit: true,
          },
        });

        if (!product) {
          throw new NotFoundException(
            `محصول با شناسه ${item.productId} پیدا نشد یا غیرفعال است.`,
          );
        }

        // محصولات ضروری در ماژول خرید پذیرفته نمی‌شوند
        if (product.productType === ProductType.ESSENTIAL) {
          throw new BadRequestException(
            `محصول ${product.name} از نوع ضروری است و نمی‌توان آن را در این ماژول خرید ثبت کرد.`,
          );
        }

        // بررسی مطابقت نوع محصول با انبار
        const expectedWarehouseType: Record<string, WarehouseType> = {
          [ProductType.FABRIC]: WarehouseType.FABRIC,
          [ProductType.TRIM]: WarehouseType.TRIM,
          [ProductType.FINISHED_CLOTHING]: WarehouseType.FINISHED_CLOTHING,
        };

        if (
          expectedWarehouseType[product.productType] !== warehouse.warehouseType
        ) {
          throw new BadRequestException(
            `محصول ${product.name} با نوع این انبار مطابقت ندارد.`,
          );
        }

        // بررسی واحد اندازه‌گیری
        const unit = await unitRepository.findOne({
          where: {
            id: item.unitId,
            isActive: true,
          },
        });

        if (!unit) {
          throw new NotFoundException(
            `واحد اندازه‌گیری با شناسه ${item.unitId} پیدا نشد یا غیرفعال است.`,
          );
        }

        if (
          product.productType === ProductType.FABRIC &&
          unit.category !== UnitCategory.FABRIC
        ) {
          throw new BadRequestException(
            `واحد انتخاب‌شده برای محصول پارچه معتبر نیست.`,
          );
        }

        if (
          product.productType === ProductType.TRIM &&
          unit.category !== UnitCategory.TRIM
        ) {
          throw new BadRequestException(
            `واحد انتخاب‌شده برای محصول خرج‌کار معتبر نیست.`,
          );
        }

        if (product.productType === ProductType.FINISHED_CLOTHING) {
          if (
            unit.category !== UnitCategory.MEASUREMENT ||
            unit.symbol !== 'pcs'
          ) {
            throw new BadRequestException(
              'واحد اندازه‌گیری لباس آماده باید عدد (pcs) باشد.',
            );
          }
        }

        // بررسی واحد پایه محصول
        if (!product.baseUnitId) {
          throw new BadRequestException(
            `برای محصول ${product.name} واحد پایه تعیین نشده است.`,
          );
        }

        // بررسی نوع واریانت
        let variant: ProductVariant | null = null;

        if (item.variantId) {
          variant = await variantRepository.findOne({
            where: {
              id: item.variantId,
              productId: product.id,
              isActive: true,
            },
          });

          if (!variant) {
            throw new NotFoundException(
              `تنوع محصول ${product.name} پیدا نشد یا غیرفعال است.`,
            );
          }
        }

        if (product.productType === ProductType.TRIM && item.variantId) {
          throw new BadRequestException(
            'برای محصولات خرج‌کار انتخاب تنوع مجاز نیست.',
          );
        }

        if (
          product.productType === ProductType.FINISHED_CLOTHING &&
          !item.variantId
        ) {
          throw new BadRequestException(
            `برای محصول لباس آماده ${product.name} انتخاب رنگ و سایز الزامی است.`,
          );
        }

        if (
          product.productType === ProductType.FABRIC &&
          variant &&
          (!variant.fabricType || variant.sizeId !== null)
        ) {
          throw new BadRequestException(
            'تنوع انتخاب‌شده برای محصول پارچه معتبر نیست.',
          );
        }

        if (
          product.productType === ProductType.FINISHED_CLOTHING &&
          variant &&
          (!variant.colorId || !variant.sizeId || variant.fabricType !== null)
        ) {
          throw new BadRequestException(
            'تنوع انتخاب‌شده برای لباس آماده معتبر نیست.',
          );
        }

        preparedItems.push({
          product,
          variant,
          unit,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: this.formatCents(lineTotalCents),
          notes: item.notes ?? null,
        });
      }

      // 5. بررسی پرداخت اولیه
      let initialPaymentAmount = 0n;

      if (initialPayment) {
        initialPaymentAmount = this.toScaledInteger(initialPayment.amount, 2);

        if (initialPaymentAmount <= 0n) {
          throw new BadRequestException(
            'مبلغ پرداخت اولیه باید بیشتر از صفر باشد.',
          );
        }

        if (initialPaymentAmount > totalAmountInCents) {
          throw new BadRequestException(
            'مبلغ پرداخت اولیه نمی‌تواند بیشتر از مجموع خرید باشد.',
          );
        }
      }

      // 6. ساخت شماره خرید
      const purchaseNumber = this.generatePurchaseNumber();

      // 7. ثبت خرید
      const purchase = purchaseRepository.create({
        shopId,
        warehouseId,
        supplierId,
        purchaseNumber,
        supplierInvoiceNumber: supplierInvoiceNumber ?? null,
        purchaseDate,
        status: PurchaseStatus.DRAFT,
        totalAmount: this.formatCents(totalAmountInCents),
        notes: notes ?? null,
      });

      const savedPurchase = await purchaseRepository.save(purchase);

      // 8. ثبت اقلام خرید
      const purchaseItems = preparedItems.map((item) =>
        purchaseItemRepository.create({
          purchaseId: savedPurchase.id,
          productId: item.product.id,
          variantId: item.variant?.id ?? null,
          unitId: item.unit.id,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
          notes: item.notes,
        }),
      );

      await purchaseItemRepository.save(purchaseItems);

      // 9. ثبت پرداخت اولیه در صورت موجود بودن
      if (initialPayment) {
        const payment = paymentRepository.create({
          purchaseId: savedPurchase.id,
          amount: initialPayment.amount,
          paymentMethod: initialPayment.paymentMethod,
          paymentDate: new Date(),
          referenceNumber: initialPayment.referenceNumber ?? null,
          notes: initialPayment.notes ?? null,
        });

        await paymentRepository.save(payment);
      }

      // 10. پاسخ نهایی
      return {
        message: 'خرید با موفقیت ثبت شد.',
        purchase: savedPurchase,
        items: purchaseItems,
        initialPayment: initialPayment
          ? {
              amount: initialPayment.amount,
              paymentMethod: initialPayment.paymentMethod,
            }
          : null,
        totalPaid: this.formatCents(initialPaymentAmount),
        remainingDebt: this.formatCents(
          totalAmountInCents - initialPaymentAmount,
        ),
      };
    });
  }

  private generatePurchaseNumber(): string {
    const date = new Date()
      .toISOString()
      .replace(/[-:T.Z]/g, '')
      .slice(0, 14);

    const random = randomBytes(4).toString('hex').toUpperCase();

    return `PUR-${date}-${random}`;
  }

  private validateUniquePurchaseItems(
    items: {
      productId: string;
      variantId?: string | null;
    }[],
  ): void {
    const seenItems = new Set<string>();

    for (const item of items) {
      const variantId = item.variantId ?? null;

      const uniqueKey =
        variantId === null
          ? `${item.productId}:null`
          : `${item.productId}:${variantId}`;

      if (seenItems.has(uniqueKey)) {
        throw new BadRequestException(
          variantId === null
            ? 'یک محصول نمی‌تواند در یک فاکتور خرید بیش از یک‌بار ثبت شود.'
            : 'یک تنوع از محصول نمی‌تواند در یک فاکتور خرید بیش از یک‌بار ثبت شود.',
        );
      }

      seenItems.add(uniqueKey);
    }
  }

  private toScaledInteger(value: string, scale: number): bigint {
    const [integerPart, decimalPart = ''] = value.split('.');
    const normalizedDecimal = decimalPart.padEnd(scale, '0');

    return (
      BigInt(integerPart) * 10n ** BigInt(scale) +
      BigInt(normalizedDecimal.slice(0, scale) || '0')
    );
  }

  private formatCents(value: bigint): string {
    const integerPart = value / 100n;
    const decimalPart = (value % 100n).toString().padStart(2, '0');

    return `${integerPart}.${decimalPart}`;
  }

  async addPayment(
    userId: string,
    shopId: string,
    purchaseId: string,
    dto: CreatePurchasePaymentDto,
  ) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const paymentAmount = this.toScaledInteger(dto.amount, 2);

    if (paymentAmount <= 0n) {
      throw new BadRequestException('مبلغ پرداخت باید بیشتر از صفر باشد.');
    }

    return this.dataSource.transaction(async (manager) => {
      const purchaseRepository = manager.getRepository(Purchase);
      const paymentRepository = manager.getRepository(PurchasePayment);

      // قفل خرید برای جلوگیری از پرداخت هم‌زمان
      const purchase = await purchaseRepository.findOne({
        where: {
          id: purchaseId,
          shopId,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!purchase) {
        throw new NotFoundException('خرید مورد نظر پیدا نشد.');
      }

      if (purchase.status === PurchaseStatus.CANCELLED) {
        throw new BadRequestException(
          'برای خرید لغوشده نمی‌توان پرداخت ثبت کرد.',
        );
      }

      // محاسبه مجموع پرداخت‌های قبلی
      const paymentResult = await paymentRepository
        .createQueryBuilder('payment')
        .select('COALESCE(SUM(payment.amount), 0)', 'totalPaid')
        .where('payment.purchaseId = :purchaseId', { purchaseId })
        .getRawOne();

      const totalPaid = this.toScaledInteger(
        String(paymentResult.totalPaid),
        2,
      );

      const totalAmount = this.toScaledInteger(purchase.totalAmount, 2);

      const remainingDebt = totalAmount - totalPaid;

      if (paymentAmount > remainingDebt) {
        throw new BadRequestException(
          `مبلغ پرداخت بیشتر از بدهی باقی‌مانده است. بدهی باقی‌مانده: ${this.formatCents(remainingDebt)}`,
        );
      }

      // ثبت پرداخت
      const payment = paymentRepository.create({
        purchaseId: purchase.id,
        amount: dto.amount,
        paymentMethod: dto.paymentMethod,
        paymentDate: new Date(),
        referenceNumber: dto.referenceNumber ?? null,
        notes: dto.notes ?? null,
      });

      const savedPayment = await paymentRepository.save(payment);

      const newTotalPaid = totalPaid + paymentAmount;
      const newRemainingDebt = totalAmount - newTotalPaid;

      return {
        message: 'پرداخت با موفقیت ثبت شد.',
        payment: savedPayment,
        totalAmount: purchase.totalAmount,
        totalPaid: this.formatCents(newTotalPaid),
        remainingDebt: this.formatCents(newRemainingDebt),
      };
    });
  }

  async getPayments(userId: string, shopId: string, purchaseId: string) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const purchase = await this.purchaseRepository.findOne({
      where: {
        id: purchaseId,
        shopId,
      },
    });

    if (!purchase) {
      throw new NotFoundException('خرید مورد نظر پیدا نشد.');
    }

    const payments = await this.dataSource.getRepository(PurchasePayment).find({
      where: { purchaseId },
      order: {
        paymentDate: 'DESC',
      },
    });

    const totalPaid = payments.reduce(
      (total, payment) => total + this.toScaledInteger(payment.amount, 2),
      0n,
    );

    const totalAmount = this.toScaledInteger(purchase.totalAmount, 2);

    return {
      purchaseId: purchase.id,
      purchaseNumber: purchase.purchaseNumber,
      totalAmount: purchase.totalAmount,
      totalPaid: this.formatCents(totalPaid),
      remainingDebt: this.formatCents(totalAmount - totalPaid),
      payments,
    };
  }

  async findAll(userId: string, shopId: string) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const purchases = await this.purchaseRepository.find({
      where: { shopId },
      relations: {
        supplier: true,
        warehouse: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    return purchases;
  }

  async cancel(userId: string, shopId: string, purchaseId: string) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const purchaseRepository = manager.getRepository(Purchase);

      const purchase = await purchaseRepository.findOne({
        where: {
          id: purchaseId,
          shopId,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!purchase) {
        throw new NotFoundException('خرید مورد نظر پیدا نشد.');
      }

      if (purchase.status === PurchaseStatus.COMPLETED) {
        throw new BadRequestException('خرید تکمیل‌شده قابل لغو نیست.');
      }

      if (purchase.status === PurchaseStatus.CANCELLED) {
        throw new BadRequestException('این خرید قبلاً لغو شده است.');
      }

      purchase.status = PurchaseStatus.CANCELLED;

      const savedPurchase = await purchaseRepository.save(purchase);

      return {
        message: 'خرید با موفقیت لغو شد.',
        purchase: savedPurchase,
      };
    });
  }

  async complete(userId: string, shopId: string, purchaseId: string) {
    // بررسی دسترسی کاربر
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const purchaseRepository = manager.getRepository(Purchase);
      const purchaseItemRepository = manager.getRepository(PurchaseItem);

      // دریافت و قفل خرید
      const purchase = await purchaseRepository.findOne({
        where: {
          id: purchaseId,
          shopId,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!purchase) {
        throw new NotFoundException('خرید مورد نظر پیدا نشد.');
      }

      if (purchase.status === PurchaseStatus.COMPLETED) {
        throw new BadRequestException('این خرید قبلاً تکمیل شده است.');
      }

      if (purchase.status === PurchaseStatus.CANCELLED) {
        throw new BadRequestException('خرید لغوشده قابل تکمیل نیست.');
      }

      // دریافت اقلام خرید
      const items = await purchaseItemRepository.find({
        where: {
          purchaseId: purchase.id,
        },
      });

      if (!items.length) {
        throw new BadRequestException(
          'این خرید هیچ قلمی ندارد و قابل تکمیل نیست.',
        );
      }

      // افزودن تمام اقلام به موجودی انبار
      for (const item of items) {
        await this.inventoryService.addStock(manager, {
          shopId: purchase.shopId,
          warehouseId: purchase.warehouseId,
          productId: item.productId,
          variantId: item.variantId,
          unitId: item.unitId,
          quantity: item.quantity,
          referenceType: InventoryReferenceType.PURCHASE,
          referenceId: purchase.id,
          createdBy: userId,
          notes: `ثبت موجودی از طریق خرید شماره ${purchase.purchaseNumber}`,
        });
      }

      // تغییر وضعیت خرید پس از موفقیت تمام عملیات انبار
      purchase.status = PurchaseStatus.COMPLETED;

      const savedPurchase = await purchaseRepository.save(purchase);

      return {
        message: 'خرید با موفقیت تکمیل شد و موجودی انبار افزایش یافت.',
        purchase: savedPurchase,
        inventoryUpdated: true,
        itemsCount: items.length,
      };
    });
  }

  async findOne(userId: string, shopId: string, purchaseId: string) {
    // بررسی دسترسی کاربر به دکان
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    // دریافت خرید
    const purchase = await this.purchaseRepository.findOne({
      where: {
        id: purchaseId,
        shopId,
      },
      relations: {
        supplier: true,
        warehouse: true,
      },
    });

    if (!purchase) {
      throw new NotFoundException('خرید مورد نظر پیدا نشد.');
    }

    // دریافت Repositoryها
    const itemRepository = this.dataSource.getRepository(PurchaseItem);

    const paymentRepository = this.dataSource.getRepository(PurchasePayment);

    // دریافت اقلام خرید
    const items = await itemRepository.find({
      where: {
        purchaseId: purchase.id,
      },
      relations: {
        product: true,
        variant: true,
        unit: true,
      },
      order: {
        id: 'ASC',
      },
    });

    // دریافت پرداخت‌های خرید
    const payments = await paymentRepository.find({
      where: {
        purchaseId: purchase.id,
      },
      order: {
        paymentDate: 'DESC',
        id: 'DESC',
      },
    });

    // محاسبه مجموع پرداخت‌ها با دقت اعشاری
    const totalPaidInCents = payments.reduce(
      (total, payment) => total + this.toScaledInteger(payment.amount, 2),
      0n,
    );

    const totalAmountInCents = this.toScaledInteger(purchase.totalAmount, 2);

    const remainingDebtInCents = totalAmountInCents - totalPaidInCents;

    return {
      message: 'جزئیات خرید با موفقیت دریافت شد.',

      purchase,

      items,

      payments,

      summary: {
        totalAmount: this.formatCents(totalAmountInCents),
        totalPaid: this.formatCents(totalPaidInCents),
        remainingDebt: this.formatCents(remainingDebtInCents),
        itemsCount: items.length,
        paymentsCount: payments.length,
      },
    };
  }

  async update(
    userId: string,
    shopId: string,
    purchaseId: string,
    updatePurchaseDto: UpdatePurchaseDto,
  ) {
    // 1. بررسی دسترسی کاربر
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const purchaseRepository = manager.getRepository(Purchase);
      const purchaseItemRepository = manager.getRepository(PurchaseItem);
      const paymentRepository = manager.getRepository(PurchasePayment);
      const warehouseRepository = manager.getRepository(Warehouse);
      const supplierRepository = manager.getRepository(Supplier);
      const productRepository = manager.getRepository(Product);
      const variantRepository = manager.getRepository(ProductVariant);
      const unitRepository = manager.getRepository(Unit);

      // 2. دریافت و قفل خرید
      const purchase = await purchaseRepository.findOne({
        where: {
          id: purchaseId,
          shopId,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!purchase) {
        throw new NotFoundException('خرید مورد نظر پیدا نشد.');
      }

      // 3. فقط خرید پیش‌نویس قابل ویرایش است
      if (purchase.status !== PurchaseStatus.DRAFT) {
        throw new BadRequestException(
          'فقط خریدهای پیش‌نویس قابل ویرایش هستند.',
        );
      }

      // 4. تعیین اطلاعات نهایی خرید
      const warehouseId = updatePurchaseDto.warehouseId ?? purchase.warehouseId;

      const supplierId = updatePurchaseDto.supplierId ?? purchase.supplierId;

      // 5. بررسی انبار
      const warehouse = await warehouseRepository.findOne({
        where: {
          id: warehouseId,
          shopId,
          isActive: true,
        },
      });

      if (!warehouse) {
        throw new NotFoundException('انبار مورد نظر پیدا نشد یا غیرفعال است.');
      }

      // 6. بررسی تأمین‌کننده
      const supplier = await supplierRepository.findOne({
        where: {
          id: supplierId,
          shopId,
          isActive: true,
        },
      });

      if (!supplier) {
        throw new NotFoundException(
          'تأمین‌کننده مورد نظر پیدا نشد یا غیرفعال است.',
        );
      }

      // 7. دریافت اقلام قبلی
      const existingItems = await purchaseItemRepository.find({
        where: {
          purchaseId: purchase.id,
        },
        order: {
          id: 'ASC',
        },
      });

      // اگر اقلام جدید ارسال نشده باشند، اقلام قبلی حفظ می‌شوند
      const itemsToProcess =
        updatePurchaseDto.items ??
        existingItems.map((item) => ({
          productId: item.productId,
          variantId: item.variantId,
          unitId: item.unitId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          notes: item.notes,
        }));

      if (itemsToProcess.length === 0) {
        throw new BadRequestException('خرید باید حداقل یک قلم داشته باشد.');
      }

      this.validateUniquePurchaseItems(itemsToProcess);

      // 8. بررسی اقلام و محاسبه مجموع خرید
      let totalAmountInCents = 0n;

      const preparedItems: {
        product: Product;
        variant: ProductVariant | null;
        unit: Unit;
        quantity: string;
        unitPrice: string;
        totalPrice: string;
        notes: string | null;
      }[] = [];

      for (const item of itemsToProcess) {
        // بررسی مقدار و قیمت
        const quantityMilli = this.toScaledInteger(item.quantity, 3);

        const unitPriceCents = this.toScaledInteger(item.unitPrice, 2);

        if (quantityMilli <= 0n) {
          throw new BadRequestException(
            'مقدار هر قلم خرید باید بیشتر از صفر باشد.',
          );
        }

        if (unitPriceCents < 0n) {
          throw new BadRequestException('قیمت واحد نمی‌تواند منفی باشد.');
        }

        // محاسبه قیمت کل قلم
        const lineTotalCents = (quantityMilli * unitPriceCents + 500n) / 1000n;

        totalAmountInCents += lineTotalCents;

        // بررسی محصول
        const product = await productRepository.findOne({
          where: {
            id: item.productId,
            shopId,
            isActive: true,
          },
        });

        if (!product) {
          throw new NotFoundException(
            `محصول با شناسه ${item.productId} پیدا نشد یا غیرفعال است.`,
          );
        }

        // محصولات ضروری در خرید مجاز نیستند
        if (product.productType === ProductType.ESSENTIAL) {
          throw new BadRequestException(
            `محصول ${product.name} از نوع ضروری است و نمی‌توان آن را در این ماژول خرید ثبت کرد.`,
          );
        }

        // بررسی مطابقت نوع محصول با انبار
        const expectedWarehouseType: Record<string, WarehouseType> = {
          [ProductType.FABRIC]: WarehouseType.FABRIC,
          [ProductType.TRIM]: WarehouseType.TRIM,
          [ProductType.FINISHED_CLOTHING]: WarehouseType.FINISHED_CLOTHING,
        };

        if (
          expectedWarehouseType[product.productType] !== warehouse.warehouseType
        ) {
          throw new BadRequestException(
            `محصول ${product.name} با نوع این انبار مطابقت ندارد.`,
          );
        }

        // بررسی واحد اندازه‌گیری
        const unit = await unitRepository.findOne({
          where: {
            id: item.unitId,
            isActive: true,
          },
        });

        if (!unit) {
          throw new NotFoundException(
            `واحد اندازه‌گیری با شناسه ${item.unitId} پیدا نشد یا غیرفعال است.`,
          );
        }

        if (
          product.productType === ProductType.FABRIC &&
          unit.category !== UnitCategory.FABRIC
        ) {
          throw new BadRequestException(
            'واحد انتخاب‌شده برای محصول پارچه معتبر نیست.',
          );
        }

        if (
          product.productType === ProductType.TRIM &&
          unit.category !== UnitCategory.TRIM
        ) {
          throw new BadRequestException(
            'واحد انتخاب‌شده برای محصول خرج‌کار معتبر نیست.',
          );
        }

        if (product.productType === ProductType.FINISHED_CLOTHING) {
          if (
            unit.category !== UnitCategory.MEASUREMENT ||
            unit.symbol !== 'pcs'
          ) {
            throw new BadRequestException(
              'واحد اندازه‌گیری لباس آماده باید عدد (pcs) باشد.',
            );
          }
        }

        // بررسی واحد پایه محصول
        if (!product.baseUnitId) {
          throw new BadRequestException(
            `برای محصول ${product.name} واحد پایه تعیین نشده است.`,
          );
        }

        // بررسی Variant
        let variant: ProductVariant | null = null;

        if (item.variantId) {
          variant = await variantRepository.findOne({
            where: {
              id: item.variantId,
              productId: product.id,
              isActive: true,
            },
          });

          if (!variant) {
            throw new NotFoundException(
              `تنوع محصول ${product.name} پیدا نشد یا غیرفعال است.`,
            );
          }
        }

        // خرج‌کار نباید Variant داشته باشد
        if (product.productType === ProductType.TRIM && item.variantId) {
          throw new BadRequestException(
            'برای محصولات خرج‌کار انتخاب تنوع مجاز نیست.',
          );
        }

        // لباس آماده باید Variant داشته باشد
        if (
          product.productType === ProductType.FINISHED_CLOTHING &&
          !item.variantId
        ) {
          throw new BadRequestException(
            `برای محصول لباس آماده ${product.name} انتخاب رنگ و سایز الزامی است.`,
          );
        }

        // بررسی Variant پارچه
        if (
          product.productType === ProductType.FABRIC &&
          variant &&
          (!variant.fabricType?.trim() || variant.sizeId !== null)
        ) {
          throw new BadRequestException(
            'تنوع انتخاب‌شده برای محصول پارچه معتبر نیست.',
          );
        }

        // بررسی Variant لباس آماده
        if (
          product.productType === ProductType.FINISHED_CLOTHING &&
          variant &&
          (!variant.colorId || !variant.sizeId || variant.fabricType !== null)
        ) {
          throw new BadRequestException(
            'تنوع انتخاب‌شده برای لباس آماده معتبر نیست.',
          );
        }

        preparedItems.push({
          product,
          variant,
          unit,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: this.formatCents(lineTotalCents),
          notes: item.notes ?? null,
        });
      }

      // 9. محاسبه مجموع پرداخت‌های قبلی
      const payments = await paymentRepository.find({
        where: {
          purchaseId: purchase.id,
        },
      });

      const totalPaidInCents = payments.reduce(
        (total, payment) => total + this.toScaledInteger(payment.amount, 2),
        0n,
      );

      // 10. بررسی اینکه مبلغ جدید کمتر از پرداخت‌های قبلی نباشد
      if (totalPaidInCents > totalAmountInCents) {
        throw new BadRequestException(
          'مبلغ کل خرید نمی‌تواند کمتر از مجموع پرداخت‌های انجام‌شده باشد.',
        );
      }

      // 11. به‌روزرسانی اطلاعات خرید
      purchase.warehouseId = warehouseId;
      purchase.supplierId = supplierId;
      purchase.totalAmount = this.formatCents(totalAmountInCents);

      if (updatePurchaseDto.supplierInvoiceNumber !== undefined) {
        purchase.supplierInvoiceNumber =
          updatePurchaseDto.supplierInvoiceNumber;
      }

      if (updatePurchaseDto.purchaseDate !== undefined) {
        purchase.purchaseDate = updatePurchaseDto.purchaseDate;
      }

      if (updatePurchaseDto.notes !== undefined) {
        purchase.notes = updatePurchaseDto.notes;
      }

      const updatedPurchase = await purchaseRepository.save(purchase);

      // 12. جایگزینی اقلام فقط در صورت ارسال items جدید
      let updatedItems = existingItems;

      if (updatePurchaseDto.items !== undefined) {
        await purchaseItemRepository.delete({
          purchaseId: purchase.id,
        });

        const newItems = preparedItems.map((item) =>
          purchaseItemRepository.create({
            purchaseId: purchase.id,
            productId: item.product.id,
            variantId: item.variant?.id ?? null,
            unitId: item.unit.id,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.totalPrice,
            notes: item.notes,
          }),
        );

        updatedItems = await purchaseItemRepository.save(newItems);
      }

      // 13. محاسبه بدهی باقی‌مانده
      const remainingDebtInCents = totalAmountInCents - totalPaidInCents;

      // 14. پاسخ نهایی
      return {
        message: 'خرید با موفقیت ویرایش شد.',
        purchase: updatedPurchase,
        items: updatedItems,
        summary: {
          totalAmount: this.formatCents(totalAmountInCents),
          totalPaid: this.formatCents(totalPaidInCents),
          remainingDebt: this.formatCents(remainingDebtInCents),
          itemsCount: updatedItems.length,
          paymentsCount: payments.length,
        },
      };
    });
  }

  async remove(userId: string, shopId: string, purchaseId: string) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const purchaseRepository = manager.getRepository(Purchase);
      const itemRepository = manager.getRepository(PurchaseItem);
      const paymentRepository = manager.getRepository(PurchasePayment);

      // دریافت خرید همراه با قفل برای جلوگیری از تغییر هم‌زمان
      const purchase = await purchaseRepository.findOne({
        where: {
          id: purchaseId,
          shopId,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!purchase) {
        throw new NotFoundException('خرید مورد نظر پیدا نشد.');
      }

      // فقط خریدهای پیش‌نویس قابل حذف هستند
      if (purchase.status !== PurchaseStatus.DRAFT) {
        throw new BadRequestException(
          'فقط خریدهایی که در حالت پیش‌نویس هستند قابل حذف می‌باشند.',
        );
      }

      // بررسی وجود پرداخت
      const hasPayments = await paymentRepository.exist({
        where: {
          purchaseId: purchase.id,
        },
      });

      if (hasPayments) {
        throw new BadRequestException(
          'این خرید دارای پرداخت می‌باشد و قابل حذف نیست.',
        );
      }

      // حذف اقلام خرید
      await itemRepository.delete({
        purchaseId: purchase.id,
      });

      // حذف خود خرید
      await purchaseRepository.remove(purchase);

      return {
        message: 'خرید با موفقیت حذف شد.',
        purchaseId: purchase.id,
      };
    });
  }

  async updatePayment(
    userId: string,
    shopId: string,
    purchaseId: string,
    paymentId: string,
    updatePaymentDto: UpdatePurchasePaymentDto,
  ) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const purchaseRepository = manager.getRepository(Purchase);
      const paymentRepository = manager.getRepository(PurchasePayment);

      // دریافت خرید و قفل کردن آن برای جلوگیری از تغییر هم‌زمان پرداخت‌ها
      const purchase = await purchaseRepository.findOne({
        where: {
          id: purchaseId,
          shopId,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!purchase) {
        throw new NotFoundException('خرید مورد نظر پیدا نشد.');
      }

      if (purchase.status === PurchaseStatus.CANCELLED) {
        throw new BadRequestException('پرداخت خرید لغوشده قابل ویرایش نیست.');
      }

      // دریافت پرداخت مربوط به همین خرید
      const payment = await paymentRepository.findOne({
        where: {
          id: paymentId,
          purchaseId: purchase.id,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!payment) {
        throw new NotFoundException('پرداخت مورد نظر پیدا نشد.');
      }

      // دریافت تمام پرداخت‌های خرید
      const payments = await paymentRepository.find({
        where: {
          purchaseId: purchase.id,
        },
      });

      // محاسبه مجموع پرداخت‌ها به‌جز پرداختی که در حال ویرایش است
      const otherPaymentsInCents = payments.reduce((total, currentPayment) => {
        if (currentPayment.id === payment.id) {
          return total;
        }

        return total + this.toScaledInteger(currentPayment.amount, 2);
      }, 0n);

      const totalAmountInCents = this.toScaledInteger(purchase.totalAmount, 2);

      // بیشترین مبلغ مجاز برای پرداخت مورد نظر
      const maxAllowedAmountInCents = totalAmountInCents - otherPaymentsInCents;

      const newAmount = updatePaymentDto.amount ?? payment.amount;

      const newAmountInCents = this.toScaledInteger(newAmount, 2);

      if (newAmountInCents <= 0n) {
        throw new BadRequestException('مبلغ پرداخت باید بیشتر از صفر باشد.');
      }

      if (newAmountInCents > maxAllowedAmountInCents) {
        const remainingDebt =
          maxAllowedAmountInCents > 0n
            ? this.formatCents(maxAllowedAmountInCents)
            : '0.00';

        throw new BadRequestException(
          `مبلغ پرداخت بیشتر از بدهی قابل پرداخت است. حداکثر مبلغ مجاز: ${remainingDebt}`,
        );
      }

      // ویرایش مبلغ
      payment.amount = newAmount;

      // ویرایش روش پرداخت
      if (updatePaymentDto.paymentMethod !== undefined) {
        payment.paymentMethod = updatePaymentDto.paymentMethod;
      }

      // ویرایش تاریخ پرداخت
      if (updatePaymentDto.paymentDate !== undefined) {
        payment.paymentDate = new Date(updatePaymentDto.paymentDate);
      }

      // ویرایش شماره رسید
      if (updatePaymentDto.referenceNumber !== undefined) {
        payment.referenceNumber = updatePaymentDto.referenceNumber;
      }

      // ویرایش توضیحات
      if (updatePaymentDto.notes !== undefined) {
        payment.notes = updatePaymentDto.notes;
      }

      const updatedPayment = await paymentRepository.save(payment);

      // محاسبه دوباره مجموع پرداخت‌ها و باقی‌داری
      const totalPaidInCents = otherPaymentsInCents + newAmountInCents;

      const remainingDebtInCents = totalAmountInCents - totalPaidInCents;

      return {
        message: 'پرداخت با موفقیت ویرایش شد.',
        payment: updatedPayment,
        totalAmount: this.formatCents(totalAmountInCents),
        totalPaid: this.formatCents(totalPaidInCents),
        remainingDebt: this.formatCents(remainingDebtInCents),
      };
    });
  }
}
