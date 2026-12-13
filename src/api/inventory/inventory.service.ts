import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager, In } from 'typeorm';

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
import { InventoryHistoryQueryDto } from './dto/inventory-history-query.dto';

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

    // اعتبارسنجی صفحه‌بندی
    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException('اطلاعات صفحه‌بندی معتبر نیست.');
    }

    // دریافت تعداد محصولات موجود در انبار
    const productQuery = this.inventoryRepository
      .createQueryBuilder('inventory')
      .select('inventory.productId', 'productId')
      .addSelect('MAX(inventory.createdAt)', 'lastUpdated')
      .where('inventory.shopId = :shopId', { shopId })
      .andWhere('inventory.warehouseId = :warehouseId', { warehouseId })
      .groupBy('inventory.productId')
      .orderBy('MAX(inventory.createdAt)', 'DESC')
      .addOrderBy('inventory.productId', 'DESC');

    const total = await productQuery.getCount();

    // دریافت شناسه محصولات صفحه فعلی
    const productRows = await productQuery
      .clone()
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany();

    const productIds = productRows.map((row) => String(row.productId));

    if (!productIds.length) {
      return {
        data: [],
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    }

    // دریافت تمام موجودی‌های محصولات صفحه فعلی
    const inventories = await this.inventoryRepository.find({
      where: {
        shopId,
        warehouseId,
        productId: In(productIds),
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

    // گروه‌بندی موجودی‌ها بر اساس محصول
    const groupedProducts = new Map<string, any>();

    for (const inventory of inventories) {
      const productId = inventory.productId;

      if (!groupedProducts.has(productId)) {
        groupedProducts.set(productId, {
          product: inventory.product,

          warehouse: inventory.warehouse,

          unit: inventory.unit,

          totalQuantity: 0n,

          variants: [],
        });
      }

      const group = groupedProducts.get(productId);

      // محاسبه دقیق مجموع موجودی
      group.totalQuantity += this.toScaledInteger(inventory.quantity, 3);

      // افزودن موجودی مستقل هر گونه
      group.variants.push({
        inventoryId: inventory.id,

        variantId: inventory.variantId,

        quantity: inventory.quantity,

        color: inventory.variant?.color
          ? {
              id: inventory.variant.color.id,
              name: inventory.variant.color.name,
              code: inventory.variant.color.code,
            }
          : null,

        size: inventory.variant?.size
          ? {
              id: inventory.variant.size.id,
              name: inventory.variant.size.name,
            }
          : null,

        fabricType: inventory.variant?.fabricType ?? null,

        widthCm: inventory.variant?.widthCm ?? null,

        variantCode: inventory.variant?.code ?? null,
      });
    }

    // تبدیل Map به آرایه و حفظ ترتیب صفحه‌بندی
    const data = productIds
      .map((productId) => {
        const group = groupedProducts.get(productId);

        if (!group) return null;

        return {
          product: {
            id: group.product.id,
            productType: group.product.productType,
            name: group.product.name,
            code: group.product.code,
            description: group.product.description,
            isActive: group.product.isActive,
            createdAt: group.product.createdAt,
            updatedAt: group.product.updatedAt,

            category: group.product.category
              ? {
                  id: group.product.category.id,
                  name: group.product.category.name,
                }
              : null,

            baseUnit: group.product.baseUnit
              ? {
                  id: group.product.baseUnit.id,
                  name: group.product.baseUnit.name,
                  symbol: group.product.baseUnit.symbol,
                }
              : null,
          },

          warehouse: {
            id: group.warehouse.id,
            name: group.warehouse.name,
            code: group.warehouse.code,
          },

          unit: group.unit
            ? {
                id: group.unit.id,
                name: group.unit.name,
                symbol: group.unit.symbol,
              }
            : null,

          totalQuantity: this.fromScaledInteger(group.totalQuantity, 3),

          variants: group.variants,
        };
      })
      .filter(Boolean);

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

  async getTransactions(userId: string, shopId: string, warehouseId?: string) {
    this.validateIds(userId, shopId);

    if (warehouseId) {
      this.validateIds(warehouseId);
    }

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const where = {
      shopId,
      ...(warehouseId && { warehouseId }),
    };

    return this.transactionRepository.find({
      where,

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

    const inventories = await this.inventoryRepository.find({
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

    if (!inventories.length) {
      throw new NotFoundException(
        'موجودی این محصول در انبار مورد نظر یافت نشد.',
      );
    }

    const first = inventories[0];

    let totalQuantity = 0n;

    const variants = inventories.map((inventory) => {
      totalQuantity += this.toScaledInteger(inventory.quantity, 3);

      return {
        inventoryId: inventory.id,
        variantId: inventory.variantId,
        quantity: inventory.quantity,

        color: inventory.variant?.color
          ? {
              id: inventory.variant.color.id,
              name: inventory.variant.color.name,
              code: inventory.variant.color.code,
            }
          : null,

        size: inventory.variant?.size
          ? {
              id: inventory.variant.size.id,
              name: inventory.variant.size.name,
            }
          : null,

        fabricType: inventory.variant?.fabricType ?? null,
        widthCm: inventory.variant?.widthCm ?? null,
        variantCode: inventory.variant?.code ?? null,
      };
    });

    return {
      product: {
        id: first.product.id,
        productType: first.product.productType,
        name: first.product.name,
        code: first.product.code,
        description: first.product.description,
        isActive: first.product.isActive,
        createdAt: first.product.createdAt,
        updatedAt: first.product.updatedAt,

        category: first.product.category
          ? {
              id: first.product.category.id,
              name: first.product.category.name,
            }
          : null,

        baseUnit: first.product.baseUnit
          ? {
              id: first.product.baseUnit.id,
              name: first.product.baseUnit.name,
              symbol: first.product.baseUnit.symbol,
            }
          : null,
      },

      warehouse: {
        id: first.warehouse.id,
        name: first.warehouse.name,
        code: first.warehouse.code,
      },

      unit: first.unit
        ? {
            id: first.unit.id,
            name: first.unit.name,
            symbol: first.unit.symbol,
          }
        : null,

      totalQuantity: this.fromScaledInteger(totalQuantity, 3),

      variants,
    };
  }

  // =========================================
  // تاریخچه ورود و خروج یک محصول در یک انبار
  // =========================================

  async getProductHistory(
    userId: string,
    shopId: string,
    warehouseId: string,
    productId: string,
    query: InventoryHistoryQueryDto,
  ) {
    // 1. بررسی شناسه‌ها
    this.validateIds(userId, shopId, warehouseId, productId);

    if (query.variantId) {
      this.validateIds(query.variantId);
    }

    // 2. بررسی دسترسی کاربر
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    // 3. دریافت Repositoryها
    const warehouseRepository =
      this.inventoryRepository.manager.getRepository(Warehouse);

    const productRepository =
      this.inventoryRepository.manager.getRepository(Product);

    const variantRepository =
      this.inventoryRepository.manager.getRepository(ProductVariant);

    // 4. بررسی وجود انبار
    const warehouse = await warehouseRepository.findOne({
      where: {
        id: warehouseId,
        shopId,
      },
    });

    if (!warehouse) {
      throw new NotFoundException('انبار مورد نظر یافت نشد.');
    }

    // 5. بررسی وجود محصول
    const product = await productRepository.findOne({
      where: {
        id: productId,
        shopId,
      },
      relations: {
        category: true,
        baseUnit: true,
      },
    });

    if (!product) {
      throw new NotFoundException('محصول مورد نظر یافت نشد.');
    }

    // 6. بررسی واریانت
    if (query.variantId) {
      const variant = await variantRepository.findOne({
        where: {
          id: query.variantId,
          productId,
        },
      });

      if (!variant) {
        throw new NotFoundException('واریانت مورد نظر یافت نشد.');
      }
    }

    // 7. ساخت شرط مشترک تاریخچه
    const historyQuery = this.transactionRepository
      .createQueryBuilder('transaction')
      .where('transaction.shopId = :shopId', { shopId })
      .andWhere('transaction.warehouseId = :warehouseId', {
        warehouseId,
      })
      .andWhere('transaction.productId = :productId', {
        productId,
      });

    // فیلتر واریانت
    if (query.variantId) {
      historyQuery.andWhere('transaction.variantId = :variantId', {
        variantId: query.variantId,
      });
    }

    // 8. محاسبه مجموع ورود و خروج
    const totals = await historyQuery
      .clone()
      .select(
        `COALESCE(
        SUM(
          CASE
            WHEN transaction.transactionType = :inType
            THEN transaction.quantity
            ELSE 0
          END
        ), 0
      )`,
        'totalIn',
      )
      .addSelect(
        `COALESCE(
        SUM(
          CASE
            WHEN transaction.transactionType = :outType
            THEN transaction.quantity
            ELSE 0
          END
        ), 0
      )`,
        'totalOut',
      )
      .setParameters({
        inType: InventoryTransactionType.IN,
        outType: InventoryTransactionType.OUT,
      })
      .getRawOne();

    // 9. محاسبه موجودی فعلی
    const stockQuery = this.inventoryRepository
      .createQueryBuilder('inventory')
      .where('inventory.shopId = :shopId', { shopId })
      .andWhere('inventory.warehouseId = :warehouseId', {
        warehouseId,
      })
      .andWhere('inventory.productId = :productId', {
        productId,
      });

    if (query.variantId) {
      stockQuery.andWhere('inventory.variantId = :variantId', {
        variantId: query.variantId,
      });
    }

    const stockResult = await stockQuery
      .select('COALESCE(SUM(inventory.quantity), 0)', 'currentStock')
      .getRawOne();

    // 10. فیلتر نوع تراکنش
    if (query.type) {
      historyQuery.andWhere('transaction.transactionType = :type', {
        type: query.type,
      });
    }

    // 11. دریافت تاریخچه با صفحه‌بندی
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const [transactions, total] = await historyQuery
      .leftJoinAndSelect('transaction.unit', 'unit')
      .leftJoinAndSelect('transaction.creator', 'creator')
      .leftJoinAndSelect('transaction.variant', 'variant')
      .leftJoinAndSelect('variant.color', 'color')
      .leftJoinAndSelect('variant.size', 'size')
      .orderBy('transaction.createdAt', 'DESC')
      .addOrderBy('transaction.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    // 12. پاسخ نهایی
    return {
      success: true,

      warehouse: {
        id: warehouse.id,
        name: warehouse.name,
        code: warehouse.code,
        warehouseType: warehouse.warehouseType,
      },

      product: {
        id: product.id,
        name: product.name,
        code: product.code,
        productType: product.productType,

        category: product.category
          ? {
              id: product.category.id,
              name: product.category.name,
            }
          : null,
      },

      summary: {
        currentStock: String(stockResult.currentStock),
        totalIn: String(totals.totalIn),
        totalOut: String(totals.totalOut),

        unit: product.baseUnit
          ? {
              id: product.baseUnit.id,
              name: product.baseUnit.name,
              symbol: product.baseUnit.symbol,
            }
          : null,
      },

      history: transactions.map((transaction) => ({
        id: transaction.id,

        type: transaction.transactionType,

        quantity: transaction.quantity,

        reference: {
          type: transaction.referenceType,
          id: transaction.referenceId,
        },

        notes: transaction.notes,

        createdBy: transaction.createdBy,

        // مشخصات کاربری که تراکنش را ثبت کرده است
        creator: transaction.creator
          ? {
              id: transaction.creator.id,
              fullName: transaction.creator.fullName,
              phone: transaction.creator.phone,
              email: transaction.creator.email,
              avatar: transaction.creator.avatar,
              systemRole: transaction.creator.systemRole,
            }
          : null,

        createdAt: transaction.createdAt,

        unit: {
          id: transaction.unit.id,
          name: transaction.unit.name,
          symbol: transaction.unit.symbol,
        },

        variant: transaction.variant
          ? {
              id: transaction.variant.id,
              code: transaction.variant.code,
              fabricType: transaction.variant.fabricType,
              widthCm: transaction.variant.widthCm,

              color: transaction.variant.color
                ? {
                    id: transaction.variant.color.id,
                    name: transaction.variant.color.name,
                    hexCode: transaction.variant.color.code,
                  }
                : null,

              size: transaction.variant.size
                ? {
                    id: transaction.variant.size.id,
                    name: transaction.variant.size.name,
                  }
                : null,
            }
          : null,
      })),

      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
