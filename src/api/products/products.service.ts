import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';

import { Product } from './entities/product.entity';
import { Category } from '../categories/entities/category.entity';

import { ProductType } from './enums/product-type.enum';

import { AccessControlService } from '../../common/access-control/access-control.service';

import { CreateProductDto } from './dto/create-product.dto';

import { generateProductCode } from 'src/common/helpers/product.helper';
import { validateIds } from 'src/common/helpers/common.helper';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    private readonly accessControlService: AccessControlService,

    private readonly dataSource: DataSource,
  ) {}

  async create(
    userId: string,
    shopId: string,
    dto: CreateProductDto,
  ): Promise<Product> {
    validateIds({
      userId,
      shopId,
      categoryId: dto.categoryId,
    });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const normalizedName = dto.name?.trim();

    if (!normalizedName) {
      throw new BadRequestException('نام محصول نمی‌تواند خالی باشد.');
    }

    if (!Object.values(ProductType).includes(dto.productType)) {
      throw new BadRequestException('نوع محصول انتخاب‌شده معتبر نیست.');
    }

    return this.dataSource.transaction(async (manager) => {
      const categoryRepository = manager.getRepository(Category);
      const productRepository = manager.getRepository(Product);

      const category = await categoryRepository.findOne({
        where: {
          id: dto.categoryId,
          shopId,
          productType: dto.productType,
          isActive: true,
        },
      });

      if (!category) {
        throw new BadRequestException(
          'دسته‌بندی انتخاب‌شده معتبر، فعال یا مربوط به این دکان نیست.',
        );
      }

      const existingProduct = await productRepository
        .createQueryBuilder('product')
        .where('product.shopId = :shopId', { shopId })
        .andWhere('LOWER(TRIM(product.name)) = LOWER(:name)', {
          name: normalizedName,
        })
        .getOne();

      if (existingProduct) {
        throw new ConflictException(
          'محصولی با این نام قبلاً در این دکان ثبت شده است.',
        );
      }

      let productCode: string | null = null;

      for (let attempt = 0; attempt < 10; attempt++) {
        const generatedCode = generateProductCode();

        const existingCode = await productRepository.findOne({
          where: {
            shopId,
            code: generatedCode,
          },
          select: {
            id: true,
          },
        });

        if (!existingCode) {
          productCode = generatedCode;
          break;
        }
      }

      if (!productCode) {
        throw new ConflictException(
          'تولید کد محصول با مشکل روبه‌رو شد. دوباره تلاش کنید.',
        );
      }

      const product = productRepository.create({
        shopId,
        categoryId: category.id,
        productType: dto.productType,
        name: normalizedName,
        description: dto.description?.trim() || null,
        code: productCode,
        isActive: true,
      });

      const savedProduct = await productRepository.save(product);

      return savedProduct;
    });
  }

  async findAll(userId: string, shopId: string): Promise<Product[]> {
    validateIds({
      userId,
      shopId,
    });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const products = await this.productRepository.find({
      where: {
        shopId,
        isActive: true,
      },
      relations: {
        category: true,
      },
      select: {
        id: true,
        productType: true,
        name: true,
        code: true,
        description: true,
        isActive: true,
        createdAt: true,
        category: {
          id: true,
          name: true,
        },
      },
      order: {
        createdAt: 'DESC',
      },
    });

    return products;
  }

  async findOne(
    userId: string,
    shopId: string,
    productId: string,
  ): Promise<Product> {
    validateIds({
      userId,
      shopId,
      productId,
    });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const product = await this.productRepository.findOne({
      where: {
        id: productId,
        shopId,
        isActive: true,
      },
      relations: {
        category: true,
      },
      select: {
        id: true,
        shopId: true,
        productType: true,
        name: true,
        code: true,
        description: true,
        isActive: true,
        createdAt: true,
        category: {
          id: true,
          name: true,
        },
      },
    });

    if (!product) {
      throw new NotFoundException('محصول مورد نظر یافت نشد.');
    }

    return product;
  }

  async update(
    userId: string,
    shopId: string,
    productId: string,
    dto: UpdateProductDto,
  ): Promise<Product> {
    validateIds({
      userId,
      shopId,
      productId,
      ...(dto.categoryId !== undefined && {
        categoryId: dto.categoryId,
      }),
    });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    if (!Object.values(dto).some((value) => value !== undefined)) {
      throw new BadRequestException(
        'حداقل یک فیلد برای ویرایش محصول باید ارسال شود.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const productRepository = manager.getRepository(Product);
      const categoryRepository = manager.getRepository(Category);

      const product = await productRepository.findOne({
        where: {
          id: productId,
          shopId,
          isActive: true,
        },
      });

      if (!product) {
        throw new NotFoundException('محصول مورد نظر یافت نشد.');
      }

      if (dto.name !== undefined) {
        const normalizedName = dto.name.trim();

        if (!normalizedName) {
          throw new BadRequestException('نام محصول نمی‌تواند خالی باشد.');
        }

        const existingProduct = await productRepository
          .createQueryBuilder('product')
          .where('product.shopId = :shopId', { shopId })
          .andWhere('product.id != :productId', { productId })
          .andWhere('LOWER(TRIM(product.name)) = LOWER(:name)', {
            name: normalizedName,
          })
          .getOne();

        if (existingProduct) {
          throw new ConflictException(
            'محصولی با این نام قبلاً در این دکان ثبت شده است.',
          );
        }

        product.name = normalizedName;
      }

      if (dto.description !== undefined) {
        product.description = dto.description.trim() || null;
      }

      if (dto.categoryId !== undefined) {
        const category = await categoryRepository.findOne({
          where: {
            id: dto.categoryId,
            shopId,
            productType: product.productType,
            isActive: true,
          },
        });

        if (!category) {
          throw new BadRequestException(
            'دسته‌بندی انتخاب‌شده معتبر، فعال یا مربوط به این دکان نیست.',
          );
        }

        product.categoryId = category.id;
      }

      if ('isActive' in dto) {
        throw new BadRequestException(
          'تغییر وضعیت محصول از این مسیر امکان‌پذیر نیست. .',
        );
      }

      const updatedProduct = await productRepository.save(product);

      return updatedProduct;
    });
  }

  async activate(
    userId: string,
    shopId: string,
    productId: string,
  ): Promise<{ message: string }> {
    validateIds({ userId, shopId, productId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const product = await this.productRepository.findOne({
      where: {
        id: productId,
        shopId,
      },
    });

    if (!product) {
      throw new NotFoundException('محصول مورد نظر یافت نشد.');
    }

    if (product.isActive) {
      throw new BadRequestException('این محصول فعال است.');
    }

    product.isActive = true;

    await this.productRepository.save(product);

    return {
      message: 'محصول موفقانه فعال شد.',
    };
  }

  async deactivate(
    userId: string,
    shopId: string,
    productId: string,
  ): Promise<{ message: string }> {
    validateIds({ userId, shopId, productId });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const product = await this.productRepository.findOne({
      where: {
        id: productId,
        shopId,
      },
    });

    if (!product) {
      throw new NotFoundException('محصول مورد نظر یافت نشد.');
    }

    if (!product.isActive) {
      throw new BadRequestException('این محصول قبلاً غیرفعال است.');
    }

    product.isActive = false;

    await this.productRepository.save(product);

    return {
      message: 'محصول موفقانه غیرفعال شد.',
    };
  }
}
