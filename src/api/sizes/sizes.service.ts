import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not } from 'typeorm';

import { Size } from './entities/size.entity';
import { CreateSizeDto } from './dto/create-size.dto';
import { UpdateSizeDto } from './dto/update-size.dto';
import { AccessControlService } from '../../common/access-control/access-control.service';

@Injectable()
export class SizesService {
  constructor(
    @InjectRepository(Size)
    private readonly sizeRepository: Repository<Size>,

    private readonly accessControlService: AccessControlService,
  ) {}

  private validateIds(ids: { [key: string]: string }) {
    for (const [key, value] of Object.entries(ids)) {
      if (!/^[1-9]\d*$/.test(value)) {
        throw new BadRequestException(`شناسه ${key} معتبر نیست.`);
      }
    }
  }

  // دریافت سایزهای فعال یک دوکان
  async findAll(userId: string, shopId: string) {
    this.validateIds({ userId, shopId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.sizeRepository.find({
      where: {
        shopId,
        isActive: true,
      },
      select: {
        id: true,
        shopId: true,
        name: true,
        sortOrder: true,
        measurements: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      order: {
        sortOrder: 'ASC',
        id: 'ASC',
      },
    });
  }

  // دریافت یک سایز مشخص
  async findOne(userId: string, shopId: string, sizeId: string) {
    this.validateIds({ userId, shopId, sizeId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const size = await this.findShopSize(shopId, sizeId);

    return {
      id: size.id,
      shopId: size.shopId,
      name: size.name,
      sortOrder: size.sortOrder,
      measurements: size.measurements,
      isActive: size.isActive,
      createdAt: size.createdAt,
      updatedAt: size.updatedAt,
    };
  }

  // ثبت سایز جدید برای دوکان
  async create(userId: string, shopId: string, dto: CreateSizeDto) {
    this.validateIds({ userId, shopId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const name = dto.name.trim();

    if (!name) {
      throw new BadRequestException('نام سایز نمی‌تواند خالی باشد.');
    }

    const existing = await this.sizeRepository.findOne({
      where: {
        shopId,
        name,
      },
    });

    if (existing) {
      throw new ConflictException('این نام سایز قبلاً ثبت شده است.');
    }

    const size = this.sizeRepository.create({
      shopId,
      name,
      sortOrder: dto.sortOrder ?? 0,
      measurements: dto.measurements ?? {},
      isActive: true,
    });

    return this.sizeRepository.save(size);
  }

  // پیدا کردن سایز متعلق به دوکان
  private async findShopSize(shopId: string, sizeId: string): Promise<Size> {
    const size = await this.sizeRepository.findOne({
      where: {
        id: sizeId,
        shopId,
      },
    });

    if (!size) {
      throw new NotFoundException(
        'سایز مورد نظر پیدا نشد یا متعلق به این دوکان نیست.',
      );
    }

    return size;
  }

  // ویرایش سایز
  async update(
    userId: string,
    shopId: string,
    sizeId: string,
    dto: UpdateSizeDto,
  ) {
    this.validateIds({ userId, shopId, sizeId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const size = await this.findShopSize(shopId, sizeId);

    if (dto.name !== undefined) {
      const name = dto.name.trim();

      if (!name) {
        throw new BadRequestException('نام سایز نمی‌تواند خالی باشد.');
      }

      const existing = await this.sizeRepository.findOne({
        where: {
          shopId,
          name,
          id: Not(sizeId),
        },
      });

      if (existing) {
        throw new ConflictException('این نام سایز قبلاً ثبت شده است.');
      }

      size.name = name;
    }

    if (dto.sortOrder !== undefined) {
      size.sortOrder = dto.sortOrder;
    }

    if (dto.measurements !== undefined) {
      const measurements = dto.measurements;

      // اگر آبجکت خالی ارسال شود، تمام اندازه‌ها پاک می‌شوند.
      size.measurements =
        Object.keys(measurements).length === 0
          ? {}
          : {
              ...size.measurements,
              ...measurements,
            };
    }

    return this.sizeRepository.save(size);
  }

  // غیرفعال‌سازی سایز
  async deactivate(userId: string, shopId: string, sizeId: string) {
    this.validateIds({ userId, shopId, sizeId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const size = await this.findShopSize(shopId, sizeId);

    if (!size.isActive) {
      throw new BadRequestException('این سایز قبلاً غیرفعال شده است.');
    }

    size.isActive = false;

    await this.sizeRepository.save(size);

    return {
      success: true,
      message: 'سایز با موفقیت غیرفعال شد.',
      id: size.id,
    };
  }

  // فعال‌سازی سایز
  async activate(userId: string, shopId: string, sizeId: string) {
    this.validateIds({ userId, shopId, sizeId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const size = await this.findShopSize(shopId, sizeId);

    if (size.isActive) {
      throw new BadRequestException('این سایز قبلاً فعال است.');
    }

    size.isActive = true;

    await this.sizeRepository.save(size);

    return {
      success: true,
      message: 'سایز با موفقیت فعال شد.',
      id: size.id,
    };
  }
}
