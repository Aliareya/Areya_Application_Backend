import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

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

  async getAll(userId: string, shopId: string): Promise<Warehouse[]> {
    validateIds({ userId, shopId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const warehouses = await this.warehouseRepository.find({
      where: {
        shopId,
      },
      select: {
        id: true,
        shopId: true,
        warehouseType: true,
        name: true,
        code: true,
        address: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    return warehouses;
  }

  async getOne(
    userId: string,
    shopId: string,
    warehouseId: string,
  ): Promise<Warehouse> {
    validateIds({ userId, shopId, warehouseId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const warehouse = await this.warehouseRepository.findOne({
      where: {
        id: warehouseId,
        shopId,
      },
      select: {
        id: true,
        shopId: true,
        warehouseType: true,
        name: true,
        code: true,
        address: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!warehouse) {
      throw new NotFoundException('انبار مورد نظر یافت نشد.');
    }

    return warehouse;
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
