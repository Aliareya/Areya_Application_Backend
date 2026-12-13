import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';

import { Warehouse } from './entities/warehouse.entity';

import { AccessControlService } from '../../common/access-control/access-control.service';
import { WarehouseType } from './enums/warehouse-type.enum';
import { validateIds } from '../../common/helpers/common.helper';
import { CreateWarehouseDto } from './dto/create-warehouse.dto';
import { generateWarehouseCode } from '../../common/helpers/warehouse.helper';
import { UpdateWarehouseDto } from './dto/update-warehouse.dto';

@Injectable()
export class WarehousesService {
  constructor(
    @InjectRepository(Warehouse)
    private readonly warehouseRepository: Repository<Warehouse>,

    private readonly accessControlService: AccessControlService,
  ) {}

  async create(
    userId: string,
    shopId: string,
    dto: CreateWarehouseDto,
  ): Promise<Warehouse> {
    validateIds({ userId, shopId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const normalizedName = dto.name.trim();

    if (!normalizedName) {
      throw new BadRequestException('نام انبار نمی‌تواند خالی باشد.');
    }

    if (!Object.values(WarehouseType).includes(dto.warehouseType)) {
      throw new BadRequestException('نوع انبار انتخاب‌شده معتبر نیست.');
    }

    const existingWarehouse = await this.warehouseRepository
      .createQueryBuilder('warehouse')
      .where('warehouse.shopId = :shopId', { shopId })
      .andWhere('LOWER(TRIM(warehouse.name)) = LOWER(:name)', {
        name: normalizedName,
      })
      .getOne();

    if (existingWarehouse) {
      throw new ConflictException(
        'انبار دیگری با این نام در این دکان قبلاً ثبت شده است.',
      );
    }

    let warehouseCode: string | null = null;

    for (let attempt = 0; attempt < 10; attempt++) {
      const generatedCode = generateWarehouseCode();

      const existingWarehouse = await this.warehouseRepository.findOne({
        where: {
          shopId,
          code: generatedCode,
        },
        select: {
          id: true,
        },
      });

      if (!existingWarehouse) {
        warehouseCode = generatedCode;
        break;
      }
    }

    if (!warehouseCode) {
      throw new ConflictException(
        'تولید کد انبار با مشکل روبه‌رو شد. دوباره تلاش کنید.',
      );
    }

    const warehouse = this.warehouseRepository.create({
      shopId,
      warehouseType: dto.warehouseType,
      name: normalizedName,
      code: warehouseCode,
      address: dto.address?.trim() || null,
      description: dto.description?.trim() || null,
      isActive: true,
    });

    return this.warehouseRepository.save(warehouse);
  }

  async getAll(userId: string, shopId: string, warehouseType?: WarehouseType) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const where: FindOptionsWhere<Warehouse> = {
      shopId,
      ...(warehouseType && { warehouseType }),
    };

    return this.warehouseRepository.find({
      where,
      order: {
        createdAt: 'DESC',
      },
    });
  }

  async getOne(userId: string, shopId: string, warehouseId: string) {
    // 1. Validate IDs
    validateIds({
      userId,
      shopId,
      warehouseId,
    });

    // 2. Validate user access
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    // 3. Get warehouse with inventory relations
    const warehouse = await this.warehouseRepository.findOne({
      where: {
        id: warehouseId,
        shopId,
      },
      relations: {
        inventories: {
          product: {
            category: true,
          },
          variant: {
            color: true,
            size: true,
          },
          unit: true,
        },
      },
    });

    // 4. Check warehouse existence
    if (!warehouse) {
      throw new NotFoundException('انبار مورد نظر یافت نشد.');
    }

    // 5. Format inventory data
    const inventory = warehouse.inventories.map((item) => ({
      id: item.id,

      product: {
        id: item.product.id,
        name: item.product.name,
        code: item.product.code,
        type: item.product.productType,

        category: item.product.category
          ? {
              id: item.product.category.id,
              name: item.product.category.name,
            }
          : null,
      },

      variant: item.variant
        ? {
            id: item.variant.id,
            code: item.variant.code,

            fabricType: item.variant.fabricType ?? null,

            widthCm:
              item.variant.widthCm !== null &&
              item.variant.widthCm !== undefined
                ? Number(item.variant.widthCm)
                : null,

            color: item.variant.color
              ? {
                  id: item.variant.color.id,
                  name: item.variant.color.name,
                  hex: item.variant.color.code,
                }
              : null,

            size: item.variant.size
              ? {
                  id: item.variant.size.id,
                  name: item.variant.size.name,
                  measurements: item.variant.size.measurements,
                }
              : null,
          }
        : null,

      stock: {
        quantity: item.quantity,

        unit: {
          id: item.unit.id,
          name: item.unit.name,
          symbol: item.unit.symbol,
          category: item.unit.category,
        },
      },

      updatedAt: item.updatedAt,
    }));

    // 6. Calculate warehouse summary
    const summary = {
      totalProducts: new Set(
        warehouse.inventories.map((item) => item.productId),
      ).size,

      totalVariants: new Set(
        warehouse.inventories
          .filter((item) => item.variantId !== null)
          .map((item) => item.variantId),
      ).size,

      totalInventoryItems: warehouse.inventories.length,
    };

    // 7. Return formatted response
    return {
      success: true,

      warehouse: {
        id: warehouse.id,
        shopId: warehouse.shopId,
        name: warehouse.name,
        code: warehouse.code,
        type: warehouse.warehouseType,
        address: warehouse.address,
        description: warehouse.description,
        isActive: warehouse.isActive,
        createdAt: warehouse.createdAt,
        updatedAt: warehouse.updatedAt,
      },

      summary,

      inventory,
    };
  }

  async update(
    userId: string,
    shopId: string,
    warehouseId: string,
    dto: UpdateWarehouseDto,
  ): Promise<Warehouse> {
    validateIds({ userId, shopId, warehouseId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    if (!Object.values(dto).some((value) => value !== undefined)) {
      throw new BadRequestException(
        'حداقل یک فیلد برای ویرایش انبار باید ارسال شود.',
      );
    }

    const warehouse = await this.warehouseRepository.findOne({
      where: {
        id: warehouseId,
        shopId,
      },
    });

    if (!warehouse) {
      throw new NotFoundException('انبار مورد نظر یافت نشد.');
    }

    if (dto.name !== undefined) {
      const normalizedName = dto.name.trim();

      if (!normalizedName) {
        throw new BadRequestException('نام انبار نمی‌تواند خالی باشد.');
      }

      const existingWarehouse = await this.warehouseRepository
        .createQueryBuilder('warehouse')
        .where('warehouse.shopId = :shopId', { shopId })
        .andWhere('warehouse.id != :warehouseId', { warehouseId })
        .andWhere('LOWER(TRIM(warehouse.name)) = LOWER(:name)', {
          name: normalizedName,
        })
        .getOne();

      if (existingWarehouse) {
        throw new ConflictException(
          'انبار دیگری با این نام در این دکان قبلاً ثبت شده است.',
        );
      }

      warehouse.name = normalizedName;
    }

    if (dto.address !== undefined) {
      warehouse.address = dto.address.trim() || null;
    }

    if (dto.description !== undefined) {
      warehouse.description = dto.description.trim() || null;
    }

    const updatedWarehouse = await this.warehouseRepository.save(warehouse);

    return updatedWarehouse;
  }

  async deactivate(
    userId: string,
    shopId: string,
    warehouseId: string,
  ): Promise<{ message: string }> {
    validateIds({ userId, shopId, warehouseId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const warehouse = await this.warehouseRepository.findOne({
      where: {
        id: warehouseId,
        shopId,
      },
    });

    if (!warehouse) {
      throw new NotFoundException('انبار مورد نظر یافت نشد.');
    }

    if (!warehouse.isActive) {
      throw new BadRequestException('این انبار قبلاً غیرفعال شده است.');
    }

    warehouse.isActive = false;

    await this.warehouseRepository.save(warehouse);

    return {
      message: 'انبار موفقانه غیرفعال شد.',
    };
  }

  async activate(
    userId: string,
    shopId: string,
    warehouseId: string,
  ): Promise<{ message: string }> {
    validateIds({ userId, shopId, warehouseId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const warehouse = await this.warehouseRepository.findOne({
      where: { id: warehouseId, shopId },
    });

    if (!warehouse) {
      throw new NotFoundException('انبار مورد نظر یافت نشد.');
    }

    if (warehouse.isActive) {
      throw new BadRequestException('این انبار قبلاً فعال است.');
    }

    warehouse.isActive = true;

    await this.warehouseRepository.save(warehouse);

    return {
      message: 'انبار موفقانه فعال شد.',
    };
  }
}
