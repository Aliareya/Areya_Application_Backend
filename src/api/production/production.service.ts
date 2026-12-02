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
    // بررسی شناسه‌ها
    this.validateIds(userId, shopId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    // بررسی اقلام لباس آماده
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('حداقل یک نوع لباس آماده باید ثبت شود.');
    }

    // مواد مصرفی می‌تواند خالی باشد؛
    // مثلاً وقتی کارگاه تمام مواد را خودش تهیه کرده باشد.
    const materials = dto.materials ?? [];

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

      // =====================================
      // دریافت انبارهای همان دکان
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
      // ایجاد شماره تحویل
      // =====================================

      const deliveryNumber = this.generateDeliveryNumber();

      // =====================================
      // ثبت معلومات اصلی تحویل
      // =====================================

      const deliveryRepository = manager.getRepository(ProductionDelivery);

      const delivery = deliveryRepository.create({
        shopId,
        deliveryNumber,
        deliveryDate: dto.deliveryDate,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
      });

      const savedDelivery = await deliveryRepository.save(delivery);

      // =====================================
      // ثبت لباس‌های آماده
      // =====================================

      const itemRepository = manager.getRepository(ProductionDeliveryItem);

      for (const item of dto.items) {
        // اعتبارسنجی شناسه‌ها
        this.validateIds(item.productId, item.variantId);

        // دریافت محصول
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

        // دریافت Variant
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

        // بررسی ساختار Variant لباس آماده
        if (
          !variant.colorId ||
          !variant.sizeId ||
          variant.fabricType !== null
        ) {
          throw new BadRequestException(
            `مشخصات رنگ و سایز محصول ${product.name} معتبر نیست.`,
          );
        }

        // ثبت قلم تحویل
        const savedItem = itemRepository.create({
          deliveryId: savedDelivery.id,
          productId: product.id,
          variantId: variant.id,
          quantity: item.quantity,
          notes: item.notes?.trim() || null,
        });

        await itemRepository.save(savedItem);

        // افزایش موجودی لباس آماده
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
      }

      // =====================================
      // ثبت مواد مصرف‌شده
      // =====================================

      const materialRepository = manager.getRepository(
        ProductionDeliveryMaterial,
      );

      for (const material of materials) {
        // اعتبارسنجی شناسه‌ها
        this.validateIds(
          material.productId,
          material.unitId,
          ...(material.variantId ? [material.variantId] : []),
        );

        // دریافت محصول
        const product = await productRepository.findOne({
          where: {
            id: material.productId,
            shopId,
            isActive: true,
          },
        });

        if (!product) {
          throw new NotFoundException(
            `محصول مصرفی با شناسه ${material.productId} پیدا نشد یا غیرفعال است.`,
          );
        }

        // تعیین انبار بر اساس نوع محصول
        let warehouse: Warehouse;

        if (product.productType === ProductType.FABRIC) {
          warehouse = fabricWarehouse;
        } else if (product.productType === ProductType.TRIM) {
          warehouse = trimWarehouse;
        } else {
          throw new BadRequestException(
            `محصول ${product.name} از نوع پارچه یا خرج‌کار نیست.`,
          );
        }

        // =================================
        // بررسی واحد اندازه‌گیری
        // =================================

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
          product.productType === ProductType.FABRIC
            ? UnitCategory.FABRIC
            : UnitCategory.TRIM;

        if (unit.category !== expectedUnitCategory) {
          throw new BadRequestException(
            `واحد اندازه‌گیری انتخاب‌شده با نوع محصول ${product.name} مطابقت ندارد.`,
          );
        }

        // =================================
        // بررسی Variant ماده مصرفی
        // =================================

        if (material.variantId) {
          const variant = await variantRepository.findOne({
            where: {
              id: material.variantId,
              productId: product.id,
              isActive: true,
            },
          });

          if (!variant) {
            throw new NotFoundException(
              `تنوع انتخاب‌شده برای محصول ${product.name} پیدا نشد یا غیرفعال است.`,
            );
          }

          // خرج‌کار نباید Variant داشته باشد
          if (product.productType === ProductType.TRIM) {
            throw new BadRequestException(
              'برای محصولات خرج‌کار نمی‌توان تنوع انتخاب کرد.',
            );
          }

          // بررسی ساختار Variant پارچه
          if (
            product.productType === ProductType.FABRIC &&
            (!variant.fabricType?.trim() || variant.sizeId !== null)
          ) {
            throw new BadRequestException(
              `مشخصات پارچه ${product.name} معتبر نیست.`,
            );
          }
        }

        // =================================
        // ثبت ماده مصرفی در سند تحویل
        // =================================

        const savedMaterial = materialRepository.create({
          deliveryId: savedDelivery.id,
          productId: product.id,
          variantId: material.variantId ?? null,
          unitId: unit.id,
          quantity: material.quantity,
          notes: material.notes?.trim() || null,
        });

        await materialRepository.save(savedMaterial);

        // =================================
        // کاهش موجودی پارچه یا خرج‌کار
        // =================================

        await this.inventoryService.removeStock(manager, {
          shopId,
          warehouseId: warehouse.id,
          productId: product.id,
          variantId: material.variantId ?? null,
          unitId: unit.id,
          quantity: material.quantity,
          referenceType: InventoryReferenceType.PRODUCTION,
          referenceId: savedDelivery.id,
          createdBy: userId,
          notes: `مصرف در تحویل تولیدی ${deliveryNumber}`,
        });
      }

      // =====================================
      // دریافت سند نهایی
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
          },
          materials: {
            product: true,
            variant: true,
            unit: true,
          },
        },
      });

      return {
        message: 'تحویل تولیدی با موفقیت ثبت شد.',
        delivery: result,
      };
    });
  }
}
