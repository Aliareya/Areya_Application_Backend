import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'crypto';

import { ProductionDelivery } from './entities/production-delivery.entity';
import { ProductionDeliveryItem } from './entities/production-delivery-item.entity';
import { ProductionDeliveryMaterial } from './entities/production-delivery-material.entity';

import { CreateProductionDeliveryDto } from './dto/create-production-delivery.dto';

import { InventoryService } from '../inventory/inventory.service';

import { Warehouse } from '../warehouses/entities/warehouse.entity';
import { WarehouseType } from '../warehouses/enums/warehouse-type.enum';

import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { ProductType } from '../products/enums/product-type.enum';

import { Unit, UnitCategory } from '../units/entities/unit.entity';

import { AccessControlService } from '../../common/access-control/access-control.service';
import { InventoryReferenceType } from '../inventory/enums/inventory.enum';
import { UpdateProductionDeliveryDto } from './dto/update-production-delivery.dto';

@Injectable()
export class ProductionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly inventoryService: InventoryService,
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
  // ساخت شماره تحویل
  // =========================================

  private generateDeliveryNumber(): string {
    const date = new Date()
      .toISOString()
      .replace(/[-:T.Z]/g, '')
      .slice(0, 14);

    const random = randomBytes(4).toString('hex').toUpperCase();

    return `DEL-${date}-${random}`;
  }

  // =========================================
  // دریافت انبار فعال یک دکان
  // =========================================

  private async getWarehouse(
    repository: Repository<Warehouse>,
    shopId: string,
    warehouseType: WarehouseType,
  ): Promise<Warehouse> {
    const warehouse = await repository.findOne({
      where: {
        shopId,
        warehouseType,
        isActive: true,
      },
    });

    if (!warehouse) {
      throw new NotFoundException(
        `انبار ${warehouseType} برای این دکان پیدا نشد یا غیرفعال است.`,
      );
    }

    return warehouse;
  }

  // =========================================
  // ثبت تحویل تولید
  // =========================================

  async create(
    userId: string,
    shopId: string,
    dto: CreateProductionDeliveryDto,
  ) {
    this.validateIds(userId, shopId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('حداقل یک نوع لباس آماده باید ثبت شود.');
    }

    // جلوگیری از ثبت دوباره یک Variant در یک تحویل
    const variantIds = dto.items.map((item) => item.variantId);

    if (new Set(variantIds).size !== variantIds.length) {
      throw new BadRequestException(
        'یک مشخصات لباس را نمی‌توانید چند بار در یک تحویل ثبت کنید.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const warehouseRepository = manager.getRepository(Warehouse);
      const productRepository = manager.getRepository(Product);
      const variantRepository = manager.getRepository(ProductVariant);
      const unitRepository = manager.getRepository(Unit);

      const deliveryRepository = manager.getRepository(ProductionDelivery);
      const itemRepository = manager.getRepository(ProductionDeliveryItem);
      const materialRepository = manager.getRepository(
        ProductionDeliveryMaterial,
      );

      // =====================================
      // دریافت انبارهای دکان
      // =====================================

      const fabricWarehouse = await this.getWarehouse(
        warehouseRepository,
        shopId,
        WarehouseType.FABRIC,
      );

      const trimWarehouse = await this.getWarehouse(
        warehouseRepository,
        shopId,
        WarehouseType.TRIM,
      );

      const finishedWarehouse = await this.getWarehouse(
        warehouseRepository,
        shopId,
        WarehouseType.FINISHED_CLOTHING,
      );

      // =====================================
      // ایجاد سند اصلی تحویل
      // =====================================

      const deliveryNumber = this.generateDeliveryNumber();

      const delivery = deliveryRepository.create({
        shopId,
        deliveryNumber,
        deliveryDate: dto.deliveryDate,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
      });

      const savedDelivery = await deliveryRepository.save(delivery);

      // =====================================
      // ثبت لباس‌ها و مواد مصرفی هر لباس
      // =====================================

      for (const item of dto.items) {
        // ---------------------------------
        // اعتبارسنجی شناسه‌های لباس
        // ---------------------------------

        this.validateIds(item.productId, item.variantId);

        // ---------------------------------
        // دریافت محصول لباس آماده
        // ---------------------------------

        const product = await productRepository.findOne({
          where: {
            id: item.productId,
            shopId,
            isActive: true,
          },
        });

        if (!product) {
          throw new NotFoundException(
            `محصول لباس آماده با شناسه ${item.productId} پیدا نشد یا غیرفعال است.`,
          );
        }

        if (product.productType !== ProductType.FINISHED_CLOTHING) {
          throw new BadRequestException(
            `محصول ${product.name} از نوع لباس آماده نیست.`,
          );
        }

        if (!product.baseUnitId) {
          throw new BadRequestException(
            `واحد پایه محصول ${product.name} مشخص نشده است.`,
          );
        }

        // ---------------------------------
        // دریافت Variant لباس
        // ---------------------------------

        const variant = await variantRepository.findOne({
          where: {
            id: item.variantId,
            productId: product.id,
            isActive: true,
          },
        });

        if (!variant) {
          throw new NotFoundException(
            `تنوع انتخاب‌شده برای محصول ${product.name} پیدا نشد یا غیرفعال است.`,
          );
        }

        if (!variant.colorId || !variant.sizeId || variant.fabricType != null) {
          throw new BadRequestException(
            `مشخصات رنگ و سایز محصول ${product.name} معتبر نیست.`,
          );
        }

        // ---------------------------------
        // ثبت ردیف لباس در سند تحویل
        // ---------------------------------

        const savedItem = itemRepository.create({
          deliveryId: savedDelivery.id,
          productId: product.id,
          variantId: variant.id,
          quantity: item.quantity,
          notes: item.notes?.trim() || null,
        });

        const createdItem = await itemRepository.save(savedItem);

        // ---------------------------------
        // افزایش موجودی لباس آماده
        // ---------------------------------

        await this.inventoryService.addStock(manager, {
          shopId,
          warehouseId: finishedWarehouse.id,
          productId: product.id,
          variantId: variant.id,
          unitId: product.baseUnitId,
          quantity: item.quantity,
          referenceType: InventoryReferenceType.PRODUCTION,
          referenceId: savedDelivery.id,
          createdBy: userId,
          notes: `تحویل تولیدی ${deliveryNumber}`,
        });

        // =================================
        // ثبت مواد مصرفی همین ردیف لباس
        // =================================

        const materials = item.materials ?? [];

        for (const material of materials) {
          // ---------------------------------
          // اعتبارسنجی شناسه‌های ماده مصرفی
          // ---------------------------------

          this.validateIds(
            material.productId,
            material.unitId,
            ...(material.variantId ? [material.variantId] : []),
          );

          // ---------------------------------
          // دریافت محصول مصرفی
          // ---------------------------------

          const materialProduct = await productRepository.findOne({
            where: {
              id: material.productId,
              shopId,
              isActive: true,
            },
          });

          if (!materialProduct) {
            throw new NotFoundException(
              `محصول مصرفی با شناسه ${material.productId} پیدا نشد یا غیرفعال است.`,
            );
          }

          // ---------------------------------
          // تعیین انبار ماده مصرفی
          // ---------------------------------

          let warehouse: Warehouse;

          if (materialProduct.productType === ProductType.FABRIC) {
            warehouse = fabricWarehouse;
          } else if (materialProduct.productType === ProductType.TRIM) {
            warehouse = trimWarehouse;
          } else {
            throw new BadRequestException(
              `محصول ${materialProduct.name} از نوع پارچه یا خرج‌کار نیست.`,
            );
          }

          // ---------------------------------
          // بررسی واحد اندازه‌گیری
          // ---------------------------------

          const unit = await unitRepository.findOne({
            where: {
              id: material.unitId,
              isActive: true,
            },
          });

          if (!unit) {
            throw new NotFoundException(
              `واحد اندازه‌گیری با شناسه ${material.unitId} پیدا نشد یا غیرفعال است.`,
            );
          }

          const expectedUnitCategory =
            materialProduct.productType === ProductType.FABRIC
              ? UnitCategory.FABRIC
              : UnitCategory.TRIM;

          if (unit.category !== expectedUnitCategory) {
            throw new BadRequestException(
              `واحد اندازه‌گیری انتخاب‌شده با نوع محصول ${materialProduct.name} مطابقت ندارد.`,
            );
          }

          // ---------------------------------
          // بررسی Variant ماده مصرفی
          // ---------------------------------

          if (material.variantId) {
            const materialVariant = await variantRepository.findOne({
              where: {
                id: material.variantId,
                productId: materialProduct.id,
                isActive: true,
              },
            });

            if (!materialVariant) {
              throw new NotFoundException(
                `تنوع انتخاب‌شده برای محصول ${materialProduct.name} پیدا نشد یا غیرفعال است.`,
              );
            }

            if (materialProduct.productType === ProductType.TRIM) {
              throw new BadRequestException(
                'برای محصولات خرج‌کار نمی‌توان تنوع انتخاب کرد.',
              );
            }

            if (
              materialProduct.productType === ProductType.FABRIC &&
              (!materialVariant.fabricType?.trim() ||
                materialVariant.sizeId != null)
            ) {
              throw new BadRequestException(
                `مشخصات پارچه ${materialProduct.name} معتبر نیست.`,
              );
            }
          }

          // ---------------------------------
          // ثبت ماده و اتصال به ردیف لباس
          // ---------------------------------

          const savedMaterial = materialRepository.create({
            deliveryItemId: createdItem.id,
            productId: materialProduct.id,
            variantId: material.variantId ?? null,
            unitId: unit.id,
            quantity: material.quantity,
            notes: material.notes?.trim() || null,
          });

          await materialRepository.save(savedMaterial);

          // ---------------------------------
          // کاهش موجودی ماده مصرفی
          // ---------------------------------

          await this.inventoryService.removeStock(manager, {
            shopId,
            warehouseId: warehouse.id,
            productId: materialProduct.id,
            variantId: material.variantId ?? null,
            unitId: unit.id,
            quantity: material.quantity,
            referenceType: InventoryReferenceType.PRODUCTION,
            referenceId: savedDelivery.id,
            createdBy: userId,
            notes: `مصرف در تحویل تولیدی ${deliveryNumber}`,
          });
        }
      }

      // =====================================
      // دریافت سند نهایی همراه با جزئیات
      // =====================================

      const result = await deliveryRepository.findOne({
        where: {
          id: savedDelivery.id,
          shopId,
        },
        relations: {
          items: {
            product: true,
            variant: true,
            materials: {
              product: true,
              variant: true,
              unit: true,
            },
          },
        },
      });

      return {
        message: 'تحویل تولیدی با موفقیت ثبت شد.',
        delivery: result,
      };
    });
  }

  async findAll(userId: string, shopId: string, page = 1, limit = 10) {
    this.validateIds(userId, shopId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    if (!Number.isInteger(page) || page < 1) {
      throw new BadRequestException('شماره صفحه معتبر نیست.');
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException(
        'تعداد موارد در هر صفحه باید بین ۱ تا ۱۰۰ باشد.',
      );
    }

    const deliveryRepository =
      this.dataSource.getRepository(ProductionDelivery);

    const [deliveries, total] = await deliveryRepository.findAndCount({
      where: {
        shopId,
      },
      relations: {
        creator: true,
        approver: true,
        items: {
          product: true,
          variant: true,
          materials: {
            product: true,
            variant: true,
            unit: true,
          },
        },
      },
      order: {
        deliveryDate: 'DESC',
        id: 'DESC',
      },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      message: 'فهرست تحویل‌های تولید با موفقیت دریافت شد.',
      data: deliveries,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    };
  }

  // =========================================
  // دریافت جزئیات یک تحویل تولید
  // =========================================

  async findOne(userId: string, shopId: string, deliveryId: string) {
    this.validateIds(userId, shopId, deliveryId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const deliveryRepository =
      this.dataSource.getRepository(ProductionDelivery);

    const delivery = await deliveryRepository.findOne({
      where: {
        id: deliveryId,
        shopId,
      },
      relations: {
        creator: true,
        approver: true,
        items: {
          product: true,
          variant: true,
          materials: {
            product: true,
            variant: true,
            unit: true,
          },
        },
      },
    });

    if (!delivery) {
      throw new NotFoundException('تحویل تولید مورد نظر پیدا نشد.');
    }

    return {
      message: 'جزئیات تحویل تولید با موفقیت دریافت شد.',
      data: delivery,
    };
  }

  // =========================================
  // ویرایش کامل تحویل تولید
  // =========================================

  // =========================================
  // ویرایش کامل تحویل تولید
  // =========================================

  async update(
    userId: string,
    shopId: string,
    deliveryId: string,
    dto: UpdateProductionDeliveryDto,
  ) {
    this.validateIds(userId, shopId, deliveryId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('حداقل یک نوع لباس آماده باید ثبت شود.');
    }

    const variantIds = dto.items.map((item) => item.variantId);

    if (new Set(variantIds).size !== variantIds.length) {
      throw new BadRequestException(
        'یک مشخصات لباس را نمی‌توانید چند بار در یک تحویل ثبت کنید.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const deliveryRepository = manager.getRepository(ProductionDelivery);
      const itemRepository = manager.getRepository(ProductionDeliveryItem);
      const materialRepository = manager.getRepository(
        ProductionDeliveryMaterial,
      );
      const productRepository = manager.getRepository(Product);
      const variantRepository = manager.getRepository(ProductVariant);
      const unitRepository = manager.getRepository(Unit);
      const warehouseRepository = manager.getRepository(Warehouse);

      // =====================================
      // دریافت و قفل تحویل
      // =====================================

      const delivery = await deliveryRepository
        .createQueryBuilder('delivery')
        .where('delivery.id = :deliveryId', { deliveryId })
        .andWhere('delivery.shopId = :shopId', { shopId })
        .setLock('pessimistic_write')
        .getOne();

      if (!delivery) {
        throw new NotFoundException('تحویل تولید مورد نظر پیدا نشد.');
      }

      // تحویل تأییدشده دیگر قابل ویرایش نیست.
      if (delivery.isApproved) {
        throw new BadRequestException(
          'این تحویل تولید تأیید شده است و دیگر قابل ویرایش نیست.',
        );
      }

      const oldDelivery = await deliveryRepository.findOne({
        where: { id: deliveryId, shopId },
        relations: {
          items: {
            product: true,
            variant: true,
            materials: {
              product: true,
              variant: true,
              unit: true,
            },
          },
        },
      });

      if (!oldDelivery) {
        throw new NotFoundException('تحویل تولید مورد نظر پیدا نشد.');
      }

      // =====================================
      // دریافت انبارها
      // =====================================

      const fabricWarehouse = await this.getWarehouse(
        warehouseRepository,
        shopId,
        WarehouseType.FABRIC,
      );

      const trimWarehouse = await this.getWarehouse(
        warehouseRepository,
        shopId,
        WarehouseType.TRIM,
      );

      const finishedWarehouse = await this.getWarehouse(
        warehouseRepository,
        shopId,
        WarehouseType.FINISHED_CLOTHING,
      );

      // =====================================
      // آماده‌سازی ردیف‌های قبلی
      // =====================================

      const oldItemsMap = new Map(
        oldDelivery.items.map((item) => [item.variantId, item]),
      );

      const processedOldItemIds = new Set<string>();

      // =====================================
      // پردازش لباس‌های جدید
      // =====================================

      for (const item of dto.items) {
        this.validateIds(item.productId, item.variantId);

        const product = await productRepository.findOne({
          where: {
            id: item.productId,
            shopId,
            isActive: true,
          },
        });

        if (!product) {
          throw new NotFoundException(
            `محصول لباس آماده با شناسه ${item.productId} پیدا نشد یا غیرفعال است.`,
          );
        }

        if (product.productType !== ProductType.FINISHED_CLOTHING) {
          throw new BadRequestException(
            `محصول ${product.name} از نوع لباس آماده نیست.`,
          );
        }

        if (!product.baseUnitId) {
          throw new BadRequestException(
            `واحد پایه محصول ${product.name} مشخص نشده است.`,
          );
        }

        const variant = await variantRepository.findOne({
          where: {
            id: item.variantId,
            productId: product.id,
            isActive: true,
          },
        });

        if (!variant) {
          throw new NotFoundException(
            `تنوع انتخاب‌شده برای محصول ${product.name} پیدا نشد یا غیرفعال است.`,
          );
        }

        if (!variant.colorId || !variant.sizeId || variant.fabricType != null) {
          throw new BadRequestException(
            `مشخصات رنگ و سایز محصول ${product.name} معتبر نیست.`,
          );
        }

        const oldItem = oldItemsMap.get(item.variantId);

        const newQuantity = Number(item.quantity);

        if (!Number.isFinite(newQuantity) || newQuantity <= 0) {
          throw new BadRequestException('تعداد لباس باید بیشتر از صفر باشد.');
        }

        // ---------------------------------
        // ردیف قبلی وجود دارد
        // ---------------------------------

        if (oldItem) {
          if (oldItem.productId !== product.id) {
            throw new BadRequestException(
              'مشخصات انتخاب‌شده با محصول قبلی مطابقت ندارد.',
            );
          }

          processedOldItemIds.add(oldItem.id);

          const oldQuantity = Number(oldItem.quantity);

          const difference = Number((newQuantity - oldQuantity).toFixed(3));

          if (difference > 0) {
            await this.inventoryService.addStock(manager, {
              shopId,
              warehouseId: finishedWarehouse.id,
              productId: product.id,
              variantId: variant.id,
              unitId: product.baseUnitId,
              quantity: String(difference),
              referenceType: InventoryReferenceType.PRODUCTION,
              referenceId: delivery.id,
              createdBy: userId,
              notes: `افزایش تعداد لباس در اصلاح تحویل ${delivery.deliveryNumber}`,
            });
          } else if (difference < 0) {
            await this.inventoryService.removeStock(manager, {
              shopId,
              warehouseId: finishedWarehouse.id,
              productId: product.id,
              variantId: variant.id,
              unitId: product.baseUnitId,
              quantity: String(Math.abs(difference)),
              referenceType: InventoryReferenceType.PRODUCTION,
              referenceId: delivery.id,
              createdBy: userId,
              notes: `کاهش تعداد لباس در اصلاح تحویل ${delivery.deliveryNumber}`,
            });
          }

          oldItem.quantity = item.quantity;
          oldItem.notes = item.notes?.trim() || null;

          await itemRepository.save(oldItem);
        } else {
          // ---------------------------------
          // ردیف لباس جدید
          // ---------------------------------

          const newItem = itemRepository.create({
            deliveryId: delivery.id,
            productId: product.id,
            variantId: variant.id,
            quantity: item.quantity,
            notes: item.notes?.trim() || null,
          });

          await itemRepository.save(newItem);

          await this.inventoryService.addStock(manager, {
            shopId,
            warehouseId: finishedWarehouse.id,
            productId: product.id,
            variantId: variant.id,
            unitId: product.baseUnitId,
            quantity: item.quantity,
            referenceType: InventoryReferenceType.PRODUCTION,
            referenceId: delivery.id,
            createdBy: userId,
            notes: `افزودن لباس جدید به تحویل ${delivery.deliveryNumber}`,
          });
        }
      }

      // =====================================
      // حذف لباس‌های حذف‌شده از تحویل
      // =====================================

      for (const oldItem of oldDelivery.items) {
        if (processedOldItemIds.has(oldItem.id)) {
          continue;
        }

        const oldProduct = oldItem.product;

        if (!oldProduct?.baseUnitId) {
          throw new BadRequestException('اطلاعات محصول لباس قبلی معتبر نیست.');
        }

        // کاهش موجودی لباس آماده
        await this.inventoryService.removeStock(manager, {
          shopId,
          warehouseId: finishedWarehouse.id,
          productId: oldItem.productId,
          variantId: oldItem.variantId,
          unitId: oldProduct.baseUnitId,
          quantity: oldItem.quantity,
          referenceType: InventoryReferenceType.PRODUCTION,
          referenceId: delivery.id,
          createdBy: userId,
          notes: `حذف لباس از تحویل ${delivery.deliveryNumber}`,
        });

        // ---------------------------------
        // برگشت مواد مصرفی لباس حذف‌شده
        // ---------------------------------

        for (const oldMaterial of oldItem.materials ?? []) {
          const oldMaterialProduct = oldMaterial.product;

          if (!oldMaterialProduct) {
            throw new BadRequestException(
              'اطلاعات محصول مصرفی قبلی معتبر نیست.',
            );
          }

          let warehouse: Warehouse;

          if (oldMaterialProduct.productType === ProductType.FABRIC) {
            warehouse = fabricWarehouse;
          } else if (oldMaterialProduct.productType === ProductType.TRIM) {
            warehouse = trimWarehouse;
          } else {
            throw new BadRequestException('نوع محصول مصرفی قبلی معتبر نیست.');
          }

          await this.inventoryService.addStock(manager, {
            shopId,
            warehouseId: warehouse.id,
            productId: oldMaterial.productId,
            variantId: oldMaterial.variantId,
            unitId: oldMaterial.unitId,
            quantity: oldMaterial.quantity,
            referenceType: InventoryReferenceType.PRODUCTION,
            referenceId: delivery.id,
            createdBy: userId,
            notes: `برگشت مواد مصرفی لباس حذف‌شده از تحویل ${delivery.deliveryNumber}`,
          });
        }

        // حذف مواد مصرفی و ردیف لباس
        await materialRepository.delete({
          deliveryItemId: oldItem.id,
        });

        await itemRepository.delete({
          id: oldItem.id,
        });
      }

      // =====================================
      // اصلاح مواد مصرفی
      // =====================================

      for (const item of dto.items) {
        const currentItem = await itemRepository.findOne({
          where: {
            deliveryId: delivery.id,
            variantId: item.variantId,
          },
          relations: {
            materials: {
              product: true,
              variant: true,
              unit: true,
            },
          },
        });

        if (!currentItem) {
          throw new NotFoundException(
            'ردیف لباس برای اصلاح مواد مصرفی پیدا نشد.',
          );
        }

        const oldMaterials = currentItem.materials ?? [];
        const newMaterials = item.materials ?? [];

        // ---------------------------------
        // کلید مقایسه مواد مصرفی
        // ---------------------------------

        const materialKey = (material: {
          productId: string;
          variantId?: string | null;
          unitId: string;
        }) =>
          `${material.productId}_${material.variantId ?? 'null'}_${material.unitId}`;

        const oldMaterialsMap = new Map(
          oldMaterials.map((material) => [materialKey(material), material]),
        );

        const processedMaterialIds = new Set<string>();

        // =====================================
        // پردازش مواد مصرفی جدید
        // =====================================

        for (const material of newMaterials) {
          this.validateIds(
            material.productId,
            material.unitId,
            ...(material.variantId ? [material.variantId] : []),
          );

          const materialProduct = await productRepository.findOne({
            where: {
              id: material.productId,
              shopId,
              isActive: true,
            },
          });

          if (!materialProduct) {
            throw new NotFoundException(
              `محصول مصرفی با شناسه ${material.productId} پیدا نشد یا غیرفعال است.`,
            );
          }

          let warehouse: Warehouse;

          if (materialProduct.productType === ProductType.FABRIC) {
            warehouse = fabricWarehouse;
          } else if (materialProduct.productType === ProductType.TRIM) {
            warehouse = trimWarehouse;
          } else {
            throw new BadRequestException(
              `محصول ${materialProduct.name} از نوع پارچه یا خرج‌کار نیست.`,
            );
          }

          const unit = await unitRepository.findOne({
            where: {
              id: material.unitId,
              isActive: true,
            },
          });

          if (!unit) {
            throw new NotFoundException(
              `واحد اندازه‌گیری با شناسه ${material.unitId} پیدا نشد یا غیرفعال است.`,
            );
          }

          const expectedCategory =
            materialProduct.productType === ProductType.FABRIC
              ? UnitCategory.FABRIC
              : UnitCategory.TRIM;

          if (unit.category !== expectedCategory) {
            throw new BadRequestException(
              `واحد اندازه‌گیری انتخاب‌شده با نوع محصول ${materialProduct.name} مطابقت ندارد.`,
            );
          }

          if (materialProduct.productType === ProductType.TRIM) {
            if (material.variantId) {
              throw new BadRequestException(
                `محصول خرج‌کار ${materialProduct.name} نباید تنوع داشته باشد.`,
              );
            }
          }

          if (material.variantId) {
            const materialVariant = await variantRepository.findOne({
              where: {
                id: material.variantId,
                productId: materialProduct.id,
                isActive: true,
              },
            });

            if (!materialVariant) {
              throw new NotFoundException(
                `تنوع انتخاب‌شده برای محصول ${materialProduct.name} پیدا نشد یا غیرفعال است.`,
              );
            }

            if (
              materialProduct.productType === ProductType.FABRIC &&
              (!materialVariant.fabricType?.trim() ||
                materialVariant.sizeId != null)
            ) {
              throw new BadRequestException(
                `مشخصات ماده مصرفی ${materialProduct.name} معتبر نیست.`,
              );
            }
          }

          const newQuantity = Number(material.quantity);

          if (!Number.isFinite(newQuantity) || newQuantity <= 0) {
            throw new BadRequestException(
              'مقدار ماده مصرفی باید بیشتر از صفر باشد.',
            );
          }

          const oldMaterial = oldMaterialsMap.get(materialKey(material));

          // ---------------------------------
          // ماده مصرفی قبلاً وجود داشته است
          // ---------------------------------

          if (oldMaterial) {
            processedMaterialIds.add(oldMaterial.id);

            const oldQuantity = Number(oldMaterial.quantity);

            const difference = Number((newQuantity - oldQuantity).toFixed(3));

            if (difference > 0) {
              await this.inventoryService.removeStock(manager, {
                shopId,
                warehouseId: warehouse.id,
                productId: materialProduct.id,
                variantId: material.variantId ?? null,
                unitId: unit.id,
                quantity: String(difference),
                referenceType: InventoryReferenceType.PRODUCTION,
                referenceId: delivery.id,
                createdBy: userId,
                notes: `افزایش مصرف مواد در تحویل ${delivery.deliveryNumber}`,
              });
            } else if (difference < 0) {
              await this.inventoryService.addStock(manager, {
                shopId,
                warehouseId: warehouse.id,
                productId: materialProduct.id,
                variantId: material.variantId ?? null,
                unitId: unit.id,
                quantity: String(Math.abs(difference)),
                referenceType: InventoryReferenceType.PRODUCTION,
                referenceId: delivery.id,
                createdBy: userId,
                notes: `کاهش مصرف مواد در تحویل ${delivery.deliveryNumber}`,
              });
            }

            oldMaterial.quantity = material.quantity;
            oldMaterial.notes = material.notes?.trim() || null;

            await materialRepository.save(oldMaterial);
          } else {
            // ---------------------------------
            // ماده مصرفی جدید
            // ---------------------------------

            const newMaterial = materialRepository.create({
              deliveryItemId: currentItem.id,
              productId: materialProduct.id,
              variantId: material.variantId ?? null,
              unitId: unit.id,
              quantity: material.quantity,
              notes: material.notes?.trim() || null,
            });

            await materialRepository.save(newMaterial);

            await this.inventoryService.removeStock(manager, {
              shopId,
              warehouseId: warehouse.id,
              productId: materialProduct.id,
              variantId: material.variantId ?? null,
              unitId: unit.id,
              quantity: material.quantity,
              referenceType: InventoryReferenceType.PRODUCTION,
              referenceId: delivery.id,
              createdBy: userId,
              notes: `مصرف ماده جدید در تحویل ${delivery.deliveryNumber}`,
            });
          }
        }

        // =====================================
        // برگشت و حذف مواد مصرفی حذف‌شده
        // =====================================

        for (const oldMaterial of oldMaterials) {
          if (processedMaterialIds.has(oldMaterial.id)) {
            continue;
          }

          const oldProduct = oldMaterial.product;

          if (!oldProduct) {
            throw new BadRequestException(
              'اطلاعات محصول مصرفی قبلی معتبر نیست.',
            );
          }

          let warehouse: Warehouse;

          if (oldProduct.productType === ProductType.FABRIC) {
            warehouse = fabricWarehouse;
          } else if (oldProduct.productType === ProductType.TRIM) {
            warehouse = trimWarehouse;
          } else {
            throw new BadRequestException('نوع محصول مصرفی قبلی معتبر نیست.');
          }

          await this.inventoryService.addStock(manager, {
            shopId,
            warehouseId: warehouse.id,
            productId: oldMaterial.productId,
            variantId: oldMaterial.variantId,
            unitId: oldMaterial.unitId,
            quantity: oldMaterial.quantity,
            referenceType: InventoryReferenceType.PRODUCTION,
            referenceId: delivery.id,
            createdBy: userId,
            notes: `برگشت ماده حذف‌شده از تحویل ${delivery.deliveryNumber}`,
          });

          await materialRepository.delete({
            id: oldMaterial.id,
          });
        }
      }

      // =====================================
      // اصلاح اطلاعات تحویل
      // =====================================

      delivery.deliveryDate = dto.deliveryDate;
      delivery.notes = dto.notes?.trim() || null;

      await deliveryRepository.save(delivery);

      // =====================================
      // دریافت نتیجه نهایی
      // =====================================

      const result = await deliveryRepository.findOne({
        where: {
          id: delivery.id,
          shopId,
        },
        relations: {
          creator: true,
          approver: true,
          items: {
            product: true,
            variant: true,
            materials: {
              product: true,
              variant: true,
              unit: true,
            },
          },
        },
      });

      return {
        message: 'تحویل تولید با موفقیت ویرایش شد.',
        delivery: result,
      };
    });
  }

  // =========================================
  // تأیید تحویل تولید
  // =========================================

  async approve(userId: string, shopId: string, deliveryId: string) {
    this.validateIds(userId, shopId, deliveryId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const deliveryRepository = manager.getRepository(ProductionDelivery);

      // قفل سند برای جلوگیری از تأیید هم‌زمان یا تغییر هم‌زمان آن
      const delivery = await deliveryRepository
        .createQueryBuilder('delivery')
        .where('delivery.id = :deliveryId', { deliveryId })
        .andWhere('delivery.shopId = :shopId', { shopId })
        .setLock('pessimistic_write')
        .getOne();

      if (!delivery) {
        throw new NotFoundException('تحویل تولید مورد نظر پیدا نشد.');
      }

      if (delivery.isApproved) {
        throw new BadRequestException('این تحویل تولید قبلاً تأیید شده است.');
      }

      delivery.isApproved = true;
      delivery.approvedBy = userId;
      delivery.approvedAt = new Date();

      await deliveryRepository.save(delivery);

      const result = await deliveryRepository.findOne({
        where: { id: deliveryId, shopId },
        relations: {
          creator: true,
          approver: true,
          items: {
            product: true,
            variant: true,
            materials: {
              product: true,
              variant: true,
              unit: true,
            },
          },
        },
      });

      return {
        message: 'تحویل تولید با موفقیت تأیید شد.',
        data: result,
      };
    });
  }
}
