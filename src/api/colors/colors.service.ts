import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  OnApplicationBootstrap,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, Not } from 'typeorm';

import { Color } from './entities/color.entity';
import { CreateColorDto } from './dto/create-color.dto';
import { UpdateColorDto } from './dto/update-color.dto';
import { AccessControlService } from '../../common/access-control/access-control.service';
import { SystemRole } from '../users/entities/user.entity';

@Injectable()
export class ColorsService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Color)
    private readonly colorRepository: Repository<Color>,

    private readonly accessControlService: AccessControlService,
  ) {}

  // رنگ‌های عمومی ثابت سیستم
  private readonly defaultColors = [
    { name: 'سیاه', code: '#000000' },
    { name: 'سفید', code: '#FFFFFF' },
    { name: 'صورتی', code: '#FFC0CB' },
    { name: 'کرم', code: '#F5F5DC' },
    { name: 'نقره‌ای', code: '#C0C0C0' },
  ];

  async onApplicationBootstrap(): Promise<void> {
    await this.seedDefaultColors();
  }

  // ثبت خودکار رنگ‌های عمومی

  private async seedDefaultColors(): Promise<void> {
    for (const color of this.defaultColors) {
      await this.colorRepository.query(
        `
        INSERT INTO "colors"
          ("name", "code", "shopId", "isActive", "createdAt", "updatedAt")
        SELECT
          $1::varchar,
          $2::varchar,
          NULL,
          true,
          NOW(),
          NOW()
        WHERE NOT EXISTS (
          SELECT 1
          FROM "colors"
          WHERE "shopId" IS NULL
            AND "code" = $2::varchar
        )
      `,
        [color.name, color.code],
      );
    }
  }

  // اعتبارسنجی شناسه‌ها
  private validateId(id: string, field: string): void {
    if (!/^[1-9]\d*$/.test(id)) {
      throw new BadRequestException(`${field} معتبر نیست.`);
    }
  }

  // دریافت تمام رنگ‌های عمومی و اختصاصی دوکان
  async findAll(userId: string, role: string, shopId: string) {
    this.validateId(userId, 'شناسه کاربر');
    this.validateId(shopId, 'شناسه دوکان');

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const canViewInactivePublicColors =
      role === SystemRole.OWNER || role === SystemRole.EMPLOYEE;

    return this.colorRepository.find({
      where: [
        {
          shopId: IsNull(),
          ...(canViewInactivePublicColors ? {} : { isActive: true }),
        },
        {
          shopId,
          ...(canViewInactivePublicColors ? {} : { isActive: true }),
        },
      ],
      select: {
        id: true,
        shopId: true,
        name: true,
        code: true,
        isActive: true,
      },
      order: {
        id: 'ASC',
      },
    });
  }

  // دریافت یک رنگ عمومی یا اختصاصی دوکان
  async findOne(userId: string, shopId: string, colorId: string) {
    this.validateId(userId, 'شناسه کاربر');
    this.validateId(shopId, 'شناسه دوکان');
    this.validateId(colorId, 'شناسه رنگ');

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const color = await this.colorRepository.findOne({
      where: [
        {
          id: colorId,
          shopId: IsNull(),
        },
        {
          id: colorId,
          shopId,
        },
      ],
      select: {
        id: true,
        shopId: true,
        name: true,
        code: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!color) {
      throw new NotFoundException(
        'رنگ مورد نظر پیدا نشد یا متعلق به این دوکان نیست.',
      );
    }

    return color;
  }

  // ثبت رنگ اختصاصی دوکان
  async create(userId: string, shopId: string, dto: CreateColorDto) {
    this.validateId(userId, 'شناسه کاربر');
    this.validateId(shopId, 'شناسه دوکان');

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const name = dto.name.trim();
    const code = dto.code.trim().toUpperCase();

    if (!name || !code) {
      throw new BadRequestException('نام و کد رنگ الزامی است.');
    }

    // جلوگیری از ثبت کد رنگ تکراری در همان دوکان
    const existing = await this.colorRepository.findOne({
      where: {
        shopId,
        code,
      },
    });

    if (existing) {
      throw new ConflictException('این کد رنگ قبلاً در این دوکان ثبت شده است.');
    }

    const color = this.colorRepository.create({
      shopId,
      name,
      code,
      isActive: true,
    });

    return this.colorRepository.save(color);
  }

  // دریافت رنگ اختصاصی دوکان برای مدیریت
  private async findShopColor(shopId: string, colorId: string): Promise<Color> {
    this.validateId(colorId, 'شناسه رنگ');

    const color = await this.colorRepository.findOne({
      where: {
        id: colorId,
        shopId,
      },
    });

    if (!color) {
      throw new NotFoundException('رنگ مورد نظر در این دوکان یافت نشد.');
    }

    return color;
  }

  // ویرایش رنگ اختصاصی دوکان
  async update(
    userId: string,
    shopId: string,
    colorId: string,
    dto: UpdateColorDto,
  ) {
    this.validateId(userId, 'شناسه کاربر');
    this.validateId(shopId, 'شناسه دوکان');
    this.validateId(colorId, 'شناسه رنگ');

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const color = await this.findShopColor(shopId, colorId);

    if (dto.name !== undefined) {
      const name = dto.name.trim();

      if (!name) {
        throw new BadRequestException('نام رنگ نمی‌تواند خالی باشد.');
      }

      const existingName = await this.colorRepository.findOne({
        where: {
          shopId,
          name,
          id: Not(colorId),
        },
      });

      if (existingName) {
        throw new ConflictException(
          'این نام رنگ قبلاً در این دوکان ثبت شده است.',
        );
      }

      color.name = name;
    }

    if (dto.code !== undefined) {
      const code = dto.code.trim().toUpperCase();

      if (!code) {
        throw new BadRequestException('کد رنگ نمی‌تواند خالی باشد.');
      }

      const existingCode = await this.colorRepository.findOne({
        where: {
          shopId,
          code,
          id: Not(colorId),
        },
      });

      if (existingCode) {
        throw new ConflictException(
          'این کد رنگ قبلاً در این دوکان ثبت شده است.',
        );
      }

      color.code = code;
    }

    try {
      return await this.colorRepository.save(color);
    } catch (error: any) {
      if (
        error?.code === '23505' &&
        error?.constraint === 'UQ_colors_shop_name'
      ) {
        throw new ConflictException(
          'این نام رنگ قبلاً در این دوکان ثبت شده است.',
        );
      }

      if (
        error?.code === '23505' &&
        error?.constraint === 'UQ_colors_shop_code'
      ) {
        throw new ConflictException(
          'این کد رنگ قبلاً در این دوکان ثبت شده است.',
        );
      }

      throw error;
    }
  }

  // غیرفعال‌کردن رنگ اختصاصی دوکان
  async deactivate(userId: string, shopId: string, colorId: string) {
    this.validateId(userId, 'شناسه کاربر');
    this.validateId(shopId, 'شناسه دوکان');
    this.validateId(colorId, 'شناسه رنگ');

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const color = await this.findShopColor(shopId, colorId);

    if (!color.isActive) {
      throw new BadRequestException('این رنگ قبلاً غیرفعال شده است.');
    }

    color.isActive = false;

    await this.colorRepository.save(color);

    return {
      success: true,
      message: 'رنگ با موفقیت غیرفعال شد.',
      id: color.id,
    };
  }

  // فعال‌کردن رنگ اختصاصی دوکان
  async activate(userId: string, shopId: string, colorId: string) {
    this.validateId(userId, 'شناسه کاربر');
    this.validateId(shopId, 'شناسه دوکان');
    this.validateId(colorId, 'شناسه رنگ');

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const color = await this.findShopColor(shopId, colorId);

    if (color.isActive) {
      throw new BadRequestException('این رنگ قبلاً فعال است.');
    }

    color.isActive = true;

    await this.colorRepository.save(color);

    return {
      success: true,
      message: 'رنگ با موفقیت فعال شد.',
      id: color.id,
    };
  }
}
