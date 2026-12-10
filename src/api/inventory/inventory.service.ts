import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager } from 'typeorm';

import { Inventory } from './entities/inventory.entity';
import { InventoryTransaction } from './entities/inventory-transaction.entity';

import { Warehouse } from '../warehouses/entities/warehouse.entity';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { Unit, UnitCategory } from '../units/entities/unit.entity';

import { ProductType } from '../products/enums/product-type.enum';

// مسیر این Enumها را مطابق ساختار پروژه اصلاح کنید.

import { WarehouseType } from '../warehouses/enums/warehouse-type.enum';

import { AccessControlService } from '../../common/access-control/access-control.service';
import {
  InventoryReferenceType,
  InventoryTransactionType,
} from './enums/inventory.enum';

// اطلاعات مورد نیاز برای افزایش موجودی
export interface AddStockParams {
  shopId: string;
  warehouseId: string;
  productId: string;
  variantId?: string | null;
  unitId: string;
  quantity: string;
  referenceType: InventoryReferenceType;
  referenceId: string;
  createdBy: string;
  notes?: string | null;
}

export interface RemoveStockParams {
  shopId: string;
  warehouseId: string;
  productId: string;
  variantId?: string | null;
  unitId: string;
  quantity: string;
  referenceType: InventoryReferenceType;
  referenceId: string;
  createdBy: string;
  notes?: string | null;
}

@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(Inventory)
    private readonly inventoryRepository: Repository<Inventory>,

    @InjectRepository(InventoryTransaction)
    private readonly transactionRepository: Repository<InventoryTransaction>,

    private readonly accessControlService: AccessControlService,
  ) {}

  // =========================================
  // اعتبارسنجی شناسه‌ها
  // =========================================

  private validateIds(...ids: string[]): void {
    for (const id of ids) {
      if (!/^[1-9]\d*$/.test(id)) {
        throw new BadRequestException('شناسه واردشده معتبر نیست.');
      }
    }
  }

  // =========================================
  // تبدیل عدد اعشاری به عدد صحیح مقیاس‌بندی‌شده
  // =========================================

  private toScaledInteger(value: string, scale: number): bigint {
    if (!/^\d+(\.\d+)?$/.test(value)) {
      throw new BadRequestException('مقدار عددی معتبر نیست.');
    }

    const [integerPart, decimalPart = ''] = value.split('.');

    if (decimalPart.length > scale) {
      throw new BadRequestException('تعداد ارقام اعشاری بیشتر از حد مجاز است.');
    }

    const multiplier = 10n ** BigInt(scale);

    const decimalValue = BigInt(
      (decimalPart + '0'.repeat(scale)).slice(0, scale) || '0',
    );

    return BigInt(integerPart) * multiplier + decimalValue;
  }

  // =========================================
  // تبدیل عدد صحیح مقیاس‌بندی‌شده به رشته اعشاری
  // =========================================

  private fromScaledInteger(value: bigint, scale: number): string {
    const multiplier = 10n ** BigInt(scale);

    const integerPart = value / multiplier;

    const decimalPart = (value % multiplier).toString().padStart(scale, '0');

    return `${integerPart}.${decimalPart}`;
  }

  // =========================================
  // تبدیل مقدار واحد به واحد اصلی محصول
  // =========================================

  private convertQuantity(
    quantity: string,
    enteredFactor: string,
    baseFactor: string,
  ): string {
    const quantityScaled = this.toScaledInteger(quantity, 3);

    const enteredFactorScaled = this.toScaledInteger(enteredFactor, 8);

    const baseFactorScaled = this.toScaledInteger(baseFactor, 8);

    if (
      quantityScaled <= 0n ||
      enteredFactorScaled <= 0n ||
      baseFactorScaled <= 0n
    ) {
      throw new BadRequestException('مقدار یا ضریب تبدیل واحد معتبر نیست.');
    }

    // مقدار تبدیل‌شده با سه رقم اعشار
    const numerator = quantityScaled * enteredFactorScaled;

    // گردکردن به نزدیک‌ترین مقدار با سه رقم اعشار
    const converted = (numerator + baseFactorScaled / 2n) / baseFactorScaled;

    if (converted <= 0n) {
      throw new BadRequestException('مقدار تبدیل‌شده بسیار کوچک است.');
    }

    return this.fromScaledInteger(converted, 3);
  }

  // =========================================
  // دریافت تمام موجودی‌های یک دکان
  // =========================================

  async getAll(
    userId: string,
    shopId: string,
    warehouseId: string,
    page = 1,
    limit = 10,
  ) {
    this.validateIds(userId, shopId, warehouseId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const [data, total] = await this.inventoryRepository.findAndCount({
      where: {
        shopId,
        warehouseId,
      },

      relations: {
        warehouse: true,

        product: {
          category: true,
          baseUnit: true,
        },

        variant: {
          color: true,
          size: true,
        },

        unit: true,
      },

      order: {
        createdAt: 'DESC',
      },

      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // =========================================
  // دریافت جزئیات یک موجودی
  // =========================================

  async getOne(userId: string, shopId: string, inventoryId: string) {
    this.validateIds(userId, shopId, inventoryId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const inventory = await this.inventoryRepository.findOne({
      where: {
        id: inventoryId,
        shopId,
      },

      relations: {
        warehouse: true,

        product: {
          category: true,
          baseUnit: true,
        },

        variant: {
          color: true,
          size: true,
        },

        unit: true,
      },
    });

    if (!inventory) {
      throw new NotFoundException('موجودی مورد نظر یافت نشد.');
    }

    return inventory;
  }

  // =========================================
  // دریافت تاریخچه تراکنش‌های یک دکان
  // =========================================

  async getTransactions(userId: string, shopId: string) {
    this.validateIds(userId, shopId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.transactionRepository.find({
      where: { shopId },

      relations: {
        warehouse: true,

        product: {
          category: true,
          baseUnit: true,
        },

        variant: {
          color: true,
          size: true,
        },

        unit: true,
      },

      order: {
        createdAt: 'DESC',
      },
    });
  }

  // =========================================
  // دریافت جزئیات یک تراکنش
  // =========================================

  async getTransaction(userId: string, shopId: string, transactionId: string) {
    this.validateIds(userId, shopId, transactionId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const transaction = await this.transactionRepository.findOne({
      where: {
        id: transactionId,
        shopId,
      },

      relations: {
        warehouse: true,

        product: {
          category: true,
          baseUnit: true,
        },

        variant: {
          color: true,
          size: true,
        },

        unit: true,
      },
    });

    if (!transaction) {
      throw new NotFoundException('تراکنش مورد نظر یافت نشد.');
    }

    return transaction;
  }

  // =========================================
  // افزایش موجودی
  // =========================================

  async addStock(manager: EntityManager, params: AddStockParams) {
    const {
      shopId,
      warehouseId,
      productId,
      variantId,
      unitId,
      quantity,
      referenceType,
      referenceId,
      createdBy,
      notes,
    } = params;

    // بررسی شناسه‌ها
    this.validateIds(
      shopId,
      warehouseId,
      productId,
      unitId,
      referenceId,
      createdBy,
      ...(variantId ? [variantId] : []),
    );

    // بررسی مقدار
    if (!/^\d+(\.\d{1,3})?$/.test(quantity)) {
      throw new BadRequestException(
        'مقدار ورود باید بیشتر از صفر و حداکثر دارای سه رقم اعشار باشد.',
      );
    }

    const enteredQuantity = this.toScaledInteger(quantity, 3);

    if (enteredQuantity <= 0n) {
      throw new BadRequestException('مقدار ورود باید بیشتر از صفر باشد.');
    }

    // بررسی نوع مرجع
    if (!Object.values(InventoryReferenceType).includes(referenceType)) {
      throw new BadRequestException('نوع مرجع تراکنش معتبر نیست.');
    }

    // دریافت Repositoryها از همان تراکنش دیتابیس
    const inventoryRepository = manager.getRepository(Inventory);
    const transactionRepository = manager.getRepository(InventoryTransaction);
    const warehouseRepository = manager.getRepository(Warehouse);
    const productRepository = manager.getRepository(Product);
    const variantRepository = manager.getRepository(ProductVariant);
    const unitRepository = manager.getRepository(Unit);

    // بررسی انبار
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

    // دریافت و قفل محصول
    // برای جلوگیری از مشکل PostgreSQL، رابطه baseUnit را اینجا Join نمی‌کنیم.
    const product = await productRepository.findOne({
      where: {
        id: productId,
        shopId,
        isActive: true,
      },
      lock: {
        mode: 'pessimistic_write',
      },
    });

    if (!product) {
      throw new NotFoundException('محصول مورد نظر پیدا نشد یا غیرفعال است.');
    }

    // جلوگیری از ثبت دوباره تراکنش ورود برای یک قلم خرید
    if (referenceType === InventoryReferenceType.PURCHASE) {
      const duplicateQuery = transactionRepository
        .createQueryBuilder('transaction')
        .where('transaction.shopId = :shopId', { shopId })
        .andWhere('transaction.warehouseId = :warehouseId', {
          warehouseId,
        })
        .andWhere('transaction.productId = :productId', {
          productId,
        })
        .andWhere('transaction.referenceType = :referenceType', {
          referenceType,
        })
        .andWhere('transaction.referenceId = :referenceId', {
          referenceId,
        })
        .andWhere('transaction.transactionType = :transactionType', {
          transactionType: InventoryTransactionType.IN,
        });

      if (variantId) {
        duplicateQuery.andWhere('transaction.variantId = :variantId', {
          variantId,
        });
      } else {
        duplicateQuery.andWhere('transaction.variantId IS NULL');
      }

      const duplicateTransaction = await duplicateQuery.getOne();

      if (duplicateTransaction) {
        throw new ConflictException(
          'موجودی این قلم از فاکتور خرید قبلاً ثبت شده است.',
        );
      }
    }

    // اقلام ضروری موجودی ندارند
    if (product.productType === ProductType.ESSENTIAL) {
      throw new BadRequestException('برای اقلام ضروری ثبت موجودی مجاز نیست.');
    }

    // بررسی نوع انبار متناسب با نوع محصول
    const expectedWarehouseType: Record<string, WarehouseType> = {
      [ProductType.FABRIC]: WarehouseType.FABRIC,
      [ProductType.TRIM]: WarehouseType.TRIM,
      [ProductType.FINISHED_CLOTHING]: WarehouseType.FINISHED_CLOTHING,
    };

    if (
      warehouse.warehouseType !== expectedWarehouseType[product.productType]
    ) {
      throw new BadRequestException('نوع انبار با نوع محصول مطابقت ندارد.');
    }

    // بررسی واحد اصلی محصول
    if (!product.baseUnitId) {
      throw new BadRequestException('واحد اصلی محصول مشخص نشده است.');
    }

    // دریافت جداگانه واحد اصلی محصول
    const baseUnit = await unitRepository.findOne({
      where: {
        id: product.baseUnitId,
        isActive: true,
      },
    });

    if (!baseUnit) {
      throw new BadRequestException(
        'واحد اصلی محصول مشخص نشده یا غیرفعال است.',
      );
    }

    // بررسی Variant
    let variant: ProductVariant | null = null;

    if (product.productType === ProductType.FINISHED_CLOTHING && !variantId) {
      throw new BadRequestException(
        'برای ثبت موجودی لباس آماده، انتخاب رنگ و سایز الزامی است.',
      );
    }

    if (product.productType === ProductType.TRIM && variantId) {
      throw new BadRequestException(
        'برای محصولات خرج‌کار ارسال مشخصات محصول مجاز نیست.',
      );
    }

    if (variantId) {
      variant = await variantRepository.findOne({
        where: {
          id: variantId,
          productId,
          isActive: true,
        },
      });

      if (!variant) {
        throw new BadRequestException(
          'مشخصات محصول معتبر، فعال یا مربوط به این محصول نیست.',
        );
      }
    }

    // بررسی ساختار Variant پارچه
    if (
      product.productType === ProductType.FABRIC &&
      variant &&
      (!variant.fabricType?.trim() || variant.sizeId !== null)
    ) {
      throw new BadRequestException('مشخصات پارچه انتخاب‌شده معتبر نیست.');
    }

    // بررسی ساختار Variant لباس آماده
    if (
      product.productType === ProductType.FINISHED_CLOTHING &&
      variant &&
      (!variant.colorId || !variant.sizeId || variant.fabricType !== null)
    ) {
      throw new BadRequestException('مشخصات لباس باید شامل رنگ و سایز باشد.');
    }

    // بررسی واحد واردشده
    const enteredUnit = await unitRepository.findOne({
      where: {
        id: unitId,
        isActive: true,
      },
    });

    if (!enteredUnit) {
      throw new NotFoundException('واحد اندازه‌گیری پیدا نشد یا غیرفعال است.');
    }

    // بررسی دسته‌بندی واحدها
    if (product.productType === ProductType.FABRIC) {
      if (
        enteredUnit.category !== UnitCategory.FABRIC ||
        baseUnit.category !== UnitCategory.FABRIC
      ) {
        throw new BadRequestException('واحد انتخاب‌شده برای پارچه معتبر نیست.');
      }
    }

    if (product.productType === ProductType.TRIM) {
      if (
        enteredUnit.category !== UnitCategory.TRIM ||
        baseUnit.category !== UnitCategory.TRIM
      ) {
        throw new BadRequestException(
          'واحد انتخاب‌شده برای خرج‌کار معتبر نیست.',
        );
      }
    }

    if (product.productType === ProductType.FINISHED_CLOTHING) {
      if (
        enteredUnit.category !== UnitCategory.MEASUREMENT ||
        baseUnit.category !== UnitCategory.MEASUREMENT ||
        enteredUnit.symbol !== 'pcs' ||
        baseUnit.symbol !== 'pcs'
      ) {
        throw new BadRequestException('واحد لباس آماده باید عدد باشد.');
      }
    }

    // بررسی امکان تبدیل واحد
    const lengthSymbols = ['yard', 'm', 'cm'];

    const sameUnit = enteredUnit.id === baseUnit.id;

    const bothLengthUnits =
      lengthSymbols.includes(enteredUnit.symbol) &&
      lengthSymbols.includes(baseUnit.symbol);

    // یارد فقط برای پارچه قابل استفاده است
    if (
      product.productType === ProductType.TRIM &&
      (enteredUnit.symbol === 'yard' || baseUnit.symbol === 'yard')
    ) {
      throw new BadRequestException(
        'استفاده از واحد یارد برای خرج‌کار مجاز نیست.',
      );
    }

    if (!sameUnit && !bothLengthUnits) {
      throw new BadRequestException('تبدیل این دو واحد اندازه‌گیری مجاز نیست.');
    }

    // تبدیل مقدار به واحد اصلی محصول
    const convertedQuantity = this.convertQuantity(
      quantity,
      enteredUnit.conversionFactor,
      baseUnit.conversionFactor,
    );

    // پیدا کردن موجودی فعلی
    const inventoryQuery = inventoryRepository
      .createQueryBuilder('inventory')
      .where('inventory.shopId = :shopId', {
        shopId,
      })
      .andWhere('inventory.warehouseId = :warehouseId', {
        warehouseId,
      })
      .andWhere('inventory.productId = :productId', {
        productId,
      });

    if (variantId) {
      inventoryQuery.andWhere('inventory.variantId = :variantId', {
        variantId,
      });
    } else {
      inventoryQuery.andWhere('inventory.variantId IS NULL');
    }

    const inventory = await inventoryQuery.getOne();

    let savedInventory: Inventory;

    if (inventory) {
      if (inventory.unitId !== baseUnit.id) {
        throw new BadRequestException(
          'واحد موجودی فعلی با واحد اصلی محصول مطابقت ندارد.',
        );
      }

      // جمع دقیق مقادیر اعشاری
      const currentQuantity = this.toScaledInteger(inventory.quantity, 3);
      const addedQuantity = this.toScaledInteger(convertedQuantity, 3);

      const newQuantity = currentQuantity + addedQuantity;

      savedInventory = await inventoryRepository.save({
        ...inventory,
        quantity: this.fromScaledInteger(newQuantity, 3),
      });
    } else {
      const newInventory = inventoryRepository.create({
        shopId,
        warehouseId,
        productId,
        variantId: variantId ?? null,
        unitId: baseUnit.id,
        quantity: convertedQuantity,
      });

      savedInventory = await inventoryRepository.save(newInventory);
    }

    // ثبت تاریخچه ورود موجودی
    const newTransaction = transactionRepository.create({
      shopId,
      warehouseId,
      productId,
      variantId: variantId ?? null,
      unitId: baseUnit.id,
      transactionType: InventoryTransactionType.IN,
      quantity: convertedQuantity,
      referenceType,
      referenceId,
      notes: notes?.trim() || null,
      createdBy,
    });

    const savedTransaction = await transactionRepository.save(newTransaction);

    return {
      inventory: savedInventory,
      transaction: savedTransaction,

      enteredQuantity: quantity,

      enteredUnit: {
        id: enteredUnit.id,
        name: enteredUnit.name,
        symbol: enteredUnit.symbol,
      },

      convertedQuantity,

      baseUnit: {
        id: baseUnit.id,
        name: baseUnit.name,
        symbol: baseUnit.symbol,
      },
    };
  }

  // =========================================
  // کاهش موجودی
  // =========================================

  async removeStock(manager: EntityManager, params: RemoveStockParams) {
    const {
      shopId,
      warehouseId,
      productId,
      variantId,
      unitId,
      quantity,
      referenceType,
      referenceId,
      createdBy,
      notes,
    } = params;

    // بررسی شناسه‌ها
    this.validateIds(
      shopId,
      warehouseId,
      productId,
      unitId,
      referenceId,
      createdBy,
      ...(variantId ? [variantId] : []),
    );

    // بررسی مقدار
    if (!/^\d+(\.\d{1,3})?$/.test(quantity)) {
      throw new BadRequestException(
        'مقدار خروج باید بیشتر از صفر و حداکثر دارای سه رقم اعشار باشد.',
      );
    }

    const enteredQuantity = this.toScaledInteger(quantity, 3);

    if (enteredQuantity <= 0n) {
      throw new BadRequestException('مقدار خروج باید بیشتر از صفر باشد.');
    }

    // بررسی نوع مرجع
    if (!Object.values(InventoryReferenceType).includes(referenceType)) {
      throw new BadRequestException('نوع مرجع تراکنش معتبر نیست.');
    }

    // دریافت Repositoryها از تراکنش اصلی
    const inventoryRepository = manager.getRepository(Inventory);
    const transactionRepository = manager.getRepository(InventoryTransaction);
    const warehouseRepository = manager.getRepository(Warehouse);
    const productRepository = manager.getRepository(Product);
    const variantRepository = manager.getRepository(ProductVariant);
    const unitRepository = manager.getRepository(Unit);

    // بررسی انبار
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

    // دریافت و قفل محصول
    const product = await productRepository.findOne({
      where: {
        id: productId,
        shopId,
        isActive: true,
      },
      lock: {
        mode: 'pessimistic_write',
      },
    });

    if (!product) {
      throw new NotFoundException('محصول مورد نظر پیدا نشد یا غیرفعال است.');
    }

    // اقلام ضروری موجودی ندارند
    if (product.productType === ProductType.ESSENTIAL) {
      throw new BadRequestException('برای اقلام ضروری ثبت موجودی مجاز نیست.');
    }

    // بررسی نوع انبار
    const expectedWarehouseType: Record<string, WarehouseType> = {
      [ProductType.FABRIC]: WarehouseType.FABRIC,
      [ProductType.TRIM]: WarehouseType.TRIM,
      [ProductType.FINISHED_CLOTHING]: WarehouseType.FINISHED_CLOTHING,
    };

    if (
      warehouse.warehouseType !== expectedWarehouseType[product.productType]
    ) {
      throw new BadRequestException('نوع انبار با نوع محصول مطابقت ندارد.');
    }

    // بررسی واحد اصلی محصول
    if (!product.baseUnitId) {
      throw new BadRequestException('واحد اصلی محصول مشخص نشده است.');
    }

    const baseUnit = await unitRepository.findOne({
      where: {
        id: product.baseUnitId,
        isActive: true,
      },
    });

    if (!baseUnit) {
      throw new BadRequestException(
        'واحد اصلی محصول مشخص نشده یا غیرفعال است.',
      );
    }

    // بررسی Variant
    let variant: ProductVariant | null = null;

    if (product.productType === ProductType.FINISHED_CLOTHING && !variantId) {
      throw new BadRequestException(
        'برای خروج موجودی لباس آماده، انتخاب رنگ و سایز الزامی است.',
      );
    }

    if (product.productType === ProductType.TRIM && variantId) {
      throw new BadRequestException(
        'برای محصولات خرج‌کار ارسال مشخصات محصول مجاز نیست.',
      );
    }

    if (variantId) {
      variant = await variantRepository.findOne({
        where: {
          id: variantId,
          productId,
          isActive: true,
        },
      });

      if (!variant) {
        throw new BadRequestException(
          'مشخصات محصول معتبر، فعال یا مربوط به این محصول نیست.',
        );
      }
    }

    // بررسی ساختار Variant پارچه
    if (
      product.productType === ProductType.FABRIC &&
      variant &&
      (!variant.fabricType?.trim() || variant.sizeId !== null)
    ) {
      throw new BadRequestException('مشخصات پارچه انتخاب‌شده معتبر نیست.');
    }

    // بررسی ساختار Variant لباس آماده
    if (
      product.productType === ProductType.FINISHED_CLOTHING &&
      variant &&
      (!variant.colorId || !variant.sizeId || variant.fabricType !== null)
    ) {
      throw new BadRequestException('مشخصات لباس باید شامل رنگ و سایز باشد.');
    }

    // بررسی واحد واردشده
    const enteredUnit = await unitRepository.findOne({
      where: {
        id: unitId,
        isActive: true,
      },
    });

    if (!enteredUnit) {
      throw new NotFoundException('واحد اندازه‌گیری پیدا نشد یا غیرفعال است.');
    }

    // بررسی دسته‌بندی واحدها
    if (product.productType === ProductType.FABRIC) {
      if (
        enteredUnit.category !== UnitCategory.FABRIC ||
        baseUnit.category !== UnitCategory.FABRIC
      ) {
        throw new BadRequestException('واحد انتخاب‌شده برای پارچه معتبر نیست.');
      }
    }

    if (product.productType === ProductType.TRIM) {
      if (
        enteredUnit.category !== UnitCategory.TRIM ||
        baseUnit.category !== UnitCategory.TRIM
      ) {
        throw new BadRequestException(
          'واحد انتخاب‌شده برای خرج‌کار معتبر نیست.',
        );
      }
    }

    if (product.productType === ProductType.FINISHED_CLOTHING) {
      if (
        enteredUnit.category !== UnitCategory.MEASUREMENT ||
        baseUnit.category !== UnitCategory.MEASUREMENT ||
        enteredUnit.symbol !== 'pcs' ||
        baseUnit.symbol !== 'pcs'
      ) {
        throw new BadRequestException('واحد لباس آماده باید عدد باشد.');
      }
    }

    // بررسی امکان تبدیل واحد
    const lengthSymbols = ['yard', 'm', 'cm'];

    const sameUnit = enteredUnit.id === baseUnit.id;

    const bothLengthUnits =
      lengthSymbols.includes(enteredUnit.symbol) &&
      lengthSymbols.includes(baseUnit.symbol);

    // یارد فقط برای پارچه قابل استفاده است
    if (
      product.productType === ProductType.TRIM &&
      (enteredUnit.symbol === 'yard' || baseUnit.symbol === 'yard')
    ) {
      throw new BadRequestException(
        'استفاده از واحد یارد برای خرج‌کار مجاز نیست.',
      );
    }

    if (!sameUnit && !bothLengthUnits) {
      throw new BadRequestException('تبدیل این دو واحد اندازه‌گیری مجاز نیست.');
    }

    // تبدیل مقدار به واحد اصلی محصول
    const convertedQuantity = this.convertQuantity(
      quantity,
      enteredUnit.conversionFactor,
      baseUnit.conversionFactor,
    );

    const removedQuantity = this.toScaledInteger(convertedQuantity, 3);

    // پیدا کردن و قفل موجودی
    const inventoryQuery = inventoryRepository
      .createQueryBuilder('inventory')
      .where('inventory.shopId = :shopId', { shopId })
      .andWhere('inventory.warehouseId = :warehouseId', {
        warehouseId,
      })
      .andWhere('inventory.productId = :productId', {
        productId,
      });

    if (variantId) {
      inventoryQuery.andWhere('inventory.variantId = :variantId', {
        variantId,
      });
    } else {
      inventoryQuery.andWhere('inventory.variantId IS NULL');
    }

    const inventory = await inventoryQuery
      .setLock('pessimistic_write')
      .getOne();

    if (!inventory) {
      throw new BadRequestException(
        'برای این محصول در انبار مورد نظر موجودی ثبت نشده است.',
      );
    }

    if (inventory.unitId !== baseUnit.id) {
      throw new BadRequestException(
        'واحد موجودی فعلی با واحد اصلی محصول مطابقت ندارد.',
      );
    }

    // بررسی کافی بودن موجودی
    const currentQuantity = this.toScaledInteger(inventory.quantity, 3);

    if (currentQuantity < removedQuantity) {
      throw new BadRequestException(
        `موجودی کافی نیست. موجودی فعلی: ${inventory.quantity} ${baseUnit.symbol}`,
      );
    }

    // کاهش دقیق موجودی
    const newQuantity = currentQuantity - removedQuantity;

    const savedInventory = await inventoryRepository.save({
      ...inventory,
      quantity: this.fromScaledInteger(newQuantity, 3),
    });

    // ثبت تاریخچه خروج موجودی
    const newTransaction = transactionRepository.create({
      shopId,
      warehouseId,
      productId,
      variantId: variantId ?? null,
      unitId: baseUnit.id,
      transactionType: InventoryTransactionType.OUT,
      quantity: convertedQuantity,
      referenceType,
      referenceId,
      notes: notes?.trim() || null,
      createdBy,
    });

    const savedTransaction = await transactionRepository.save(newTransaction);

    return {
      inventory: savedInventory,
      transaction: savedTransaction,

      enteredQuantity: quantity,

      enteredUnit: {
        id: enteredUnit.id,
        name: enteredUnit.name,
        symbol: enteredUnit.symbol,
      },

      convertedQuantity,

      baseUnit: {
        id: baseUnit.id,
        name: baseUnit.name,
        symbol: baseUnit.symbol,
      },
    };
  }

  async getProductInventory(
    userId: string,
    shopId: string,
    warehouseId: string,
    productId: string,
  ) {
    this.validateIds(userId, shopId, warehouseId, productId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.inventoryRepository.find({
      where: {
        shopId,
        warehouseId,
        productId,
      },

      relations: {
        warehouse: true,

        product: {
          category: true,
          baseUnit: true,
        },

        variant: {
          color: true,
          size: true,
        },

        unit: true,
      },

      order: {
        createdAt: 'DESC',
      },
    });
  }
}
