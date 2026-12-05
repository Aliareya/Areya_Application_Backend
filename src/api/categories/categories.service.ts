import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not } from 'typeorm';

import { Category } from './entities/category.entity';

import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

import { ProductType } from '../products/enums/product-type.enum';

import { AccessControlService } from '../../common/access-control/access-control.service';
import { isUniqueViolation } from '../../common/helpers/database-error.helper';
import {
  generateCategoryCode,
  normalizeCategoryName,
} from '../../common/helpers/category.helper';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    private readonly accessControlService: AccessControlService,
  ) {}

  // تولید کد یکتای دسته‌بندی
  private async createUniqueCategoryCode(
    shopId: string,
    productType: ProductType,
  ): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = generateCategoryCode(productType);

      const exists = await this.categoryRepository.exist({
        where: {
          shopId,
          code,
        },
      });

      if (!exists) {
        return code;
      }
    }

    throw new BadRequestException(
      'ساخت کد یکتای دسته‌بندی با مشکل روبه‌رو شد. لطفاً دوباره تلاش کنید.',
    );
  }

  // پیدا کردن دسته‌بندی مربوط به دکان
  private async getCategory(
    shopId: string,
    categoryId: string,
  ): Promise<Category> {
    const category = await this.categoryRepository.findOne({
      where: {
        id: categoryId,
        shopId,
      },
    });

    if (!category) {
      throw new NotFoundException('دسته‌بندی مورد نظر پیدا نشد.');
    }

    return category;
  }

  // ایجاد دسته‌بندی
  async create(userId: string, shopId: string, dto: CreateCategoryDto) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const name = normalizeCategoryName(dto.name);

    if (name.length < 2) {
      throw new BadRequestException('نام دسته‌بندی باید حداقل ۲ حرف باشد.');
    }

    const duplicate = await this.categoryRepository.exist({
      where: {
        shopId,
        name,
      },
    });

    if (duplicate) {
      throw new ConflictException(
        'این نام دسته‌بندی قبلاً در این دکان ثبت شده است.',
      );
    }

    const code = await this.createUniqueCategoryCode(shopId, dto.productType);

    const category = this.categoryRepository.create({
      shopId,
      productType: dto.productType,
      name,
      code,
      description: dto.description?.trim() || null,
      isActive: true,
    });

    try {
      const savedCategory = await this.categoryRepository.save(category);

      return {
        message: 'دسته‌بندی با موفقیت ایجاد شد.',
        category: savedCategory,
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'نام یا کد این دسته‌بندی قبلاً ثبت شده است.',
        );
      }

      throw error;
    }
  }

  // نمایش تمام دسته‌بندی‌های دکان
  async findAll(userId: string, shopId: string , productType?: ProductType) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);
    const categories = await this.categoryRepository.find({
      where: {
        shopId,
        productType: productType || undefined,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    return {
      categories,
      total: categories.length,
    };
  }

  // نمایش یک دسته‌بندی
  async findOne(userId: string, shopId: string, categoryId: string) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.getCategory(shopId, categoryId);
  }

  // ویرایش دسته‌بندی
  async update(
    userId: string,
    shopId: string,
    categoryId: string,
    dto: UpdateCategoryDto,
  ) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const category = await this.getCategory(shopId, categoryId);

    if (!category.isActive) {
      throw new BadRequestException('دسته‌بندی غیرفعال قابل ویرایش نیست.');
    }

    if (dto.name === undefined && dto.description === undefined) {
      throw new BadRequestException('حداقل یک فیلد برای ویرایش ارسال کنید.');
    }

    // ویرایش نام
    if (dto.name !== undefined) {
      const name = normalizeCategoryName(dto.name);

      if (name.length < 2) {
        throw new BadRequestException('نام دسته‌بندی باید حداقل ۲ حرف باشد.');
      }

      const duplicate = await this.categoryRepository.exist({
        where: {
          shopId,
          name,
          id: Not(category.id),
        },
      });

      if (duplicate) {
        throw new ConflictException(
          'این نام دسته‌بندی قبلاً در این دکان ثبت شده است.',
        );
      }

      category.name = name;
    }

    // ویرایش توضیحات
    if (dto.description !== undefined) {
      category.description = dto.description.trim() || null;
    }

    try {
      const updatedCategory = await this.categoryRepository.save(category);

      return {
        message: 'دسته‌بندی با موفقیت ویرایش شد.',
        category: updatedCategory,
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('نام این دسته‌بندی قبلاً ثبت شده است.');
      }

      throw error;
    }
  }

  // غیرفعال‌سازی دسته‌بندی
  async remove(userId: string, shopId: string, categoryId: string) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const category = await this.getCategory(shopId, categoryId);

    if (!category.isActive) {
      return {
        message: 'این دسته‌بندی قبلاً غیرفعال شده است.',
      };
    }

    category.isActive = false;

    await this.categoryRepository.save(category);

    return {
      message: 'دسته‌بندی با موفقیت غیرفعال شد.',
      category,
    };
  }

  // فعال‌سازی مجدد دسته‌بندی
  async activate(userId: string, shopId: string, categoryId: string) {
    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const category = await this.getCategory(shopId, categoryId);

    if (category.isActive) {
      throw new BadRequestException('این دسته‌بندی قبلاً فعال شده است.');
    }

    category.isActive = true;

    const activatedCategory = await this.categoryRepository.save(category);

    return {
      message: 'دسته‌بندی با موفقیت فعال شد.',
      category: activatedCategory,
    };
  }
}
