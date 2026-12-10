import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  DataSource,
  EntityManager,
  QueryFailedError,
} from 'typeorm';

import { Product } from './entities/product.entity';
import { Category } from '../categories/entities/category.entity';

import { ProductType } from './enums/product-type.enum';

import { AccessControlService } from '../../common/access-control/access-control.service';

import { CreateProductDto } from './dto/create-product.dto';

import { generateProductCode } from '../../common/helpers/product.helper';
import { validateIds } from '../../common/helpers/common.helper';
import { UpdateProductDto } from './dto/update-product.dto';
import { Unit, UnitCategory } from '../units/entities/unit.entity';
import { randomBytes } from 'node:crypto';
import { ProductVariant } from './entities/product-variant.entity';
import { Color } from '../colors/entities/color.entity';
import { CreateFabricVariantDto } from './dto/create-fabric-variant.dto';
import { Size } from '../sizes/entities/size.entity';
import { CreateProductVariantDto } from './dto/create-product-variant.dto';
import { SystemRole } from '../users/entities/user.entity';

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
      ...(dto.baseUnitId ? { baseUnitId: dto.baseUnitId } : {}),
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
      const unitRepository = manager.getRepository(Unit);
      const variantRepository = manager.getRepository(ProductVariant);
      const colorRepository = manager.getRepository(Color);
      const sizeRepository = manager.getRepository(Size);

      const variants = dto.variants ?? [];

      // بررسی دسته‌بندی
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

      // تعیین واحد پایه
      let baseUnit: Unit | null = null;

      if (dto.productType === ProductType.FABRIC) {
        baseUnit = await unitRepository.findOne({
          where: {
            category: UnitCategory.FABRIC,
            symbol: 'yard',
            isActive: true,
          },
        });

        if (!baseUnit) {
          throw new BadRequestException(
            'واحد پایه یارد در سیستم موجود یا فعال نیست.',
          );
        }

        if (dto.baseUnitId && dto.baseUnitId !== baseUnit.id) {
          throw new BadRequestException('واحد پایه پارچه باید یارد باشد.');
        }
      } else if (dto.productType === ProductType.TRIM) {
        if (!dto.baseUnitId) {
          throw new BadRequestException(
            'انتخاب واحد اندازه‌گیری برای خرج‌کار الزامی است.',
          );
        }

        baseUnit = await unitRepository.findOne({
          where: {
            id: dto.baseUnitId,
            category: UnitCategory.TRIM,
            isActive: true,
          },
        });

        if (!baseUnit) {
          throw new BadRequestException(
            'واحد اندازه‌گیری انتخاب‌شده برای خرج‌کار معتبر یا فعال نیست.',
          );
        }
      } else if (dto.productType === ProductType.FINISHED_CLOTHING) {
        baseUnit = await unitRepository.findOne({
          where: {
            category: UnitCategory.MEASUREMENT,
            symbol: 'pcs',
            isActive: true,
          },
        });

        if (!baseUnit) {
          throw new BadRequestException(
            'واحد پایه عدد برای لباس آماده در سیستم موجود یا فعال نیست.',
          );
        }

        if (dto.baseUnitId && dto.baseUnitId !== baseUnit.id) {
          throw new BadRequestException('واحد پایه لباس آماده باید عدد باشد.');
        }
      } else if (dto.productType === ProductType.ESSENTIAL) {
        if (dto.baseUnitId) {
          throw new BadRequestException(
            'برای این نوع محصول انتخاب واحد پایه مجاز نیست.',
          );
        }
      }

      // بررسی مجاز بودن Variant برای نوع محصول
      if (
        variants.length > 0 &&
        dto.productType !== ProductType.FABRIC &&
        dto.productType !== ProductType.FINISHED_CLOTHING
      ) {
        throw new BadRequestException(
          'ثبت Variant فقط برای پارچه و لباس آماده مجاز است.',
        );
      }

      // بررسی نام تکراری محصول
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

      // تولید کد محصول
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

      // ذخیره محصول
      const product = productRepository.create({
        shopId,
        categoryId: category.id,
        productType: dto.productType,
        baseUnitId: baseUnit?.id ?? null,
        name: normalizedName,
        description: dto.description?.trim() || null,
        code: productCode,
        isActive: true,
      });

      const savedProduct = await productRepository.save(product);

      // اگر Variant ارسال نشده باشد
      if (variants.length === 0) {
        savedProduct.variants = [];
        return savedProduct;
      }

      const newVariants: ProductVariant[] = [];

      // ==========================================
      // FABRIC VARIANTS
      // ==========================================
      if (dto.productType === ProductType.FABRIC) {
        const seenFabricVariants = new Set<string>();

        for (const item of variants) {
          const fabricType = item.fabricType?.trim();

          if (!fabricType) {
            throw new BadRequestException(
              'نوع پارچه برای هر Variant الزامی است.',
            );
          }

          if (item.sizeIds !== undefined) {
            throw new BadRequestException(
              'ارسال سایز برای Variant پارچه مجاز نیست.',
            );
          }

          if (item.colorId) {
            validateIds({ colorId: item.colorId });
            await this.validateColorAccess(
              colorRepository,
              item.colorId,
              shopId,
            );
          }

          const widthCm =
            item.widthCm !== undefined ? String(item.widthCm) : null;

          const duplicateKey = [
            fabricType.toLowerCase(),
            item.colorId ?? 'null',
            widthCm === null ? 'null' : String(Number(widthCm)),
          ].join('|');

          if (seenFabricVariants.has(duplicateKey)) {
            continue;
          }

          seenFabricVariants.add(duplicateKey);

          let code = '';
          let isUnique = false;

          for (let attempt = 0; attempt < 10; attempt++) {
            code = `VAR-${randomBytes(6).toString('hex').toUpperCase()}`;

            if (!(await variantRepository.exists({ where: { code } }))) {
              isUnique = true;
              break;
            }
          }

          if (!isUnique) {
            throw new ConflictException(
              'تولید کد یکتا برای مشخصات محصول موفق نشد.',
            );
          }

          newVariants.push(
            variantRepository.create({
              productId: savedProduct.id,
              fabricType,
              colorId: item.colorId ?? null,
              widthCm,
              sizeId: null,
              code,
              isActive: true,
            }),
          );
        }
      }

      // ==========================================
      // FINISHED CLOTHING VARIANTS
      // ==========================================
      if (dto.productType === ProductType.FINISHED_CLOTHING) {
        const seenCombinations = new Set<string>();
        const allSizeIds = new Set<string>();

        for (const item of variants) {
          if (!item.colorId) {
            throw new BadRequestException(
              'انتخاب رنگ برای Variant لباس آماده الزامی است.',
            );
          }

          if (!item.sizeIds || item.sizeIds.length === 0) {
            throw new BadRequestException(
              'انتخاب حداقل یک سایز برای هر رنگ الزامی است.',
            );
          }

          if (item.fabricType !== undefined || item.widthCm !== undefined) {
            throw new BadRequestException(
              'نوع و عرض پارچه برای Variant لباس آماده مجاز نیست.',
            );
          }

          validateIds({ colorId: item.colorId });

          await this.validateColorAccess(colorRepository, item.colorId, shopId);

          const uniqueSizeIds = [...new Set(item.sizeIds)];

          for (const sizeId of uniqueSizeIds) {
            validateIds({ sizeId });
            allSizeIds.add(sizeId);
          }

          for (const sizeId of uniqueSizeIds) {
            const combinationKey = `${item.colorId}|${sizeId}`;

            if (seenCombinations.has(combinationKey)) {
              continue;
            }

            seenCombinations.add(combinationKey);

            let code = '';
            let isUnique = false;

            for (let attempt = 0; attempt < 10; attempt++) {
              code = `VAR-${randomBytes(6).toString('hex').toUpperCase()}`;

              if (!(await variantRepository.exists({ where: { code } }))) {
                isUnique = true;
                break;
              }
            }

            if (!isUnique) {
              throw new ConflictException(
                'تولید کد یکتا برای مشخصات محصول موفق نشد.',
              );
            }

            newVariants.push(
              variantRepository.create({
                productId: savedProduct.id,
                fabricType: null,
                colorId: item.colorId,
                widthCm: null,
                sizeId,
                code,
                isActive: true,
              }),
            );
          }
        }

        // بررسی فعال بودن سایزها و تعلق آن‌ها به همین دوکان
        const sizes = await sizeRepository
          .createQueryBuilder('size')
          .where('size.id IN (:...sizeIds)', {
            sizeIds: [...allSizeIds],
          })
          .andWhere('size.isActive = :isActive', {
            isActive: true,
          })
          .andWhere('size.shopId = :shopId', {
            shopId,
          })
          .getMany();

        if (sizes.length !== allSizeIds.size) {
          throw new BadRequestException(
            'یکی از سایزهای انتخاب‌شده غیرفعال است یا متعلق به این دوکان نیست.',
          );
        }
      }

      // ذخیره تمام Variantها در همان Transaction
      const savedVariants =
        newVariants.length > 0 ? await variantRepository.save(newVariants) : [];

      savedProduct.variants = savedVariants;

      return savedProduct;
    });
  }

  async findAll(
    userId: string,
    shopId: string,
    systemRole: string,
    productType?: ProductType,
  ): Promise<Product[]> {
    validateIds({
      userId,
      shopId,
    });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const products = await this.productRepository.find({
      where: {
        shopId,
        ...(productType && { productType }),
        isActive:
          systemRole === SystemRole.EMPLOYEE || systemRole === SystemRole.OWNER
            ? undefined
            : true,
      },
      relations: {
        category: true,
        baseUnit: true,
        variants: {
          color: true,
          size: true,
        },
      },
      select: {
        id: true,
        shopId: true,
        categoryId: true,
        baseUnitId: true,
        productType: true,
        name: true,
        code: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        category: {
          id: true,
          name: true,
        },
        baseUnit: {
          id: true,
          name: true,
          symbol: true,
          category: true,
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
    systemRole: string,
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
        isActive:
          systemRole === SystemRole.EMPLOYEE || systemRole === SystemRole.OWNER
            ? undefined
            : true,
      },
      relations: {
        category: true,
        baseUnit: true,
        variants: {
          color: true,
          size: true,
        },
      },
      select: {
        id: true,
        shopId: true,
        categoryId: true,
        baseUnitId: true,
        productType: true,
        name: true,
        code: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        category: {
          id: true,
          name: true,
        },
        baseUnit: {
          id: true,
          name: true,
          symbol: true,
          category: true,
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
      ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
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

      // جلوگیری از تغییر وضعیت از این مسیر
      if ('isActive' in dto) {
        throw new BadRequestException(
          'تغییر وضعیت محصول از این مسیر امکان‌پذیر نیست.',
        );
      }

      // ویرایش نام محصول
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

      // ویرایش توضیحات
      if (dto.description !== undefined) {
        product.description = dto.description.trim() || null;
      }

      // ویرایش دسته‌بندی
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

      return productRepository.save(product);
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

  private async validateColorAccess(
    colorRepository: Repository<Color>,
    colorId: string,
    shopId: string,
  ): Promise<Color> {
    const color = await colorRepository
      .createQueryBuilder('color')
      .where('color.id = :colorId', { colorId })
      .andWhere('color.isActive = :isActive', {
        isActive: true,
      })
      .andWhere('(color.shopId IS NULL OR color.shopId = :shopId)', { shopId })
      .getOne();

    if (!color) {
      throw new NotFoundException(
        'رنگ انتخاب‌شده پیدا نشد، غیرفعال است یا متعلق به دوکان دیگری است.',
      );
    }

    return color;
  }

  async createFabricVariant(
    userId: string,
    shopId: string,
    productId: string,
    dto: CreateFabricVariantDto,
  ) {
    validateIds({
      userId,
      shopId,
      productId,
      ...(dto.colorId ? { colorId: dto.colorId } : {}),
    });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    const fabricType = dto.fabricType.trim();

    if (!fabricType) {
      throw new BadRequestException('نوع پارچه الزامی است.');
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const productRepository = manager.getRepository(Product);
        const variantRepository = manager.getRepository(ProductVariant);
        const colorRepository = manager.getRepository(Color);

        // بررسی محصول
        const product = await productRepository.findOne({
          where: {
            id: productId,
            shopId,
            isActive: true,
          },
        });

        if (!product) {
          throw new NotFoundException('محصول مورد نظر پیدا نشد.');
        }

        if (product.productType !== ProductType.FABRIC) {
          throw new BadRequestException(
            'ایجاد مشخصات پارچه فقط برای محصولات پارچه مجاز است.',
          );
        }

        // بررسی رنگ عمومی یا اختصاصی دوکان
        if (dto.colorId) {
          await this.validateColorAccess(colorRepository, dto.colorId, shopId);
        }

        // بررسی مشخصات تکراری
        const existingVariant = await variantRepository
          .createQueryBuilder('variant')
          .where('variant.productId = :productId', {
            productId,
          })
          .andWhere(
            'LOWER(BTRIM(variant.fabricType)) = LOWER(BTRIM(:fabricType))',
            { fabricType },
          )
          .andWhere('variant.colorId IS NOT DISTINCT FROM :colorId', {
            colorId: dto.colorId ?? null,
          })
          .andWhere('variant.widthCm IS NOT DISTINCT FROM :widthCm', {
            widthCm: dto.widthCm !== undefined ? String(dto.widthCm) : null,
          })
          .andWhere('variant.sizeId IS NULL')
          .getOne();

        if (existingVariant) {
          throw new ConflictException(
            'این مشخصات پارچه قبلاً برای این محصول ثبت شده است.',
          );
        }

        // تولید کد یکتا
        let code = '';
        let isUnique = false;

        for (let attempt = 0; attempt < 10; attempt++) {
          code = `VAR-${randomBytes(6).toString('hex').toUpperCase()}`;

          const codeExists = await variantRepository.exists({
            where: { code },
          });

          if (!codeExists) {
            isUnique = true;
            break;
          }
        }

        if (!isUnique) {
          throw new ConflictException(
            'تولید کد یکتا برای مشخصات محصول موفق نشد.',
          );
        }

        // ساخت Variant
        const variant = variantRepository.create({
          productId,
          fabricType,
          colorId: dto.colorId ?? null,
          widthCm: dto.widthCm !== undefined ? String(dto.widthCm) : null,
          sizeId: null,
          code,
          isActive: true,
        });

        return await variantRepository.save(variant);
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as any).driverError?.code === '23505'
      ) {
        throw new ConflictException('این مشخصات قبلاً ثبت شده است.');
      }

      throw error;
    }
  }

  async createClothingVariants(
    userId: string,
    shopId: string,
    productId: string,
    dto: CreateProductVariantDto,
  ) {
    validateIds({
      userId,
      shopId,
      productId,
      colorId: dto.colorId,
    });

    // بررسی معتبر بودن شناسه سایزها
    for (const sizeId of dto.sizeIds) {
      validateIds({ sizeId });
    }

    // جلوگیری از ارسال سایز تکراری در یک درخواست
    const uniqueSizeIds = [...new Set(dto.sizeIds)];

    if (uniqueSizeIds.length !== dto.sizeIds.length) {
      throw new BadRequestException(
        'یک سایز را نمی‌توانید چند بار انتخاب کنید.',
      );
    }

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    try {
      return await this.dataSource.transaction(async (manager) => {
        const productRepository = manager.getRepository(Product);
        const variantRepository = manager.getRepository(ProductVariant);
        const colorRepository = manager.getRepository(Color);
        const sizeRepository = manager.getRepository(Size);

        // بررسی محصول
        const product = await productRepository.findOne({
          where: {
            id: productId,
            shopId,
            isActive: true,
          },
        });

        if (!product) {
          throw new NotFoundException('محصول مورد نظر پیدا نشد.');
        }

        // بررسی نوع محصول
        if (product.productType !== ProductType.FINISHED_CLOTHING) {
          throw new BadRequestException(
            'ایجاد مشخصات رنگ و سایز فقط برای لباس‌های آماده مجاز است.',
          );
        }

        // بررسی رنگ عمومی یا اختصاصی دوکان
        await this.validateColorAccess(colorRepository, dto.colorId, shopId);

        // بررسی سایزهای فعال و اختصاصی همین دوکان
        const sizes = await sizeRepository
          .createQueryBuilder('size')
          .where('size.id IN (:...sizeIds)', {
            sizeIds: uniqueSizeIds,
          })
          .andWhere('size.isActive = :isActive', {
            isActive: true,
          })
          .andWhere('size.shopId = :shopId', {
            shopId,
          })
          .getMany();

        // پیدا کردن ترکیب‌های قبلی رنگ و سایز
        const existingVariants = await variantRepository
          .createQueryBuilder('variant')
          .select('variant.sizeId', 'sizeId')
          .where('variant.productId = :productId', {
            productId,
          })
          .andWhere('variant.colorId = :colorId', {
            colorId: dto.colorId,
          })
          .andWhere('variant.sizeId IN (:...sizeIds)', {
            sizeIds: uniqueSizeIds,
          })
          .andWhere('variant.fabricType IS NULL')
          .getRawMany<{ sizeId: string }>();

        const existingSizeIds = new Set(
          existingVariants.map((variant) => variant.sizeId),
        );

        // جداکردن سایزهایی که قبلاً ثبت نشده‌اند
        const newSizeIds = uniqueSizeIds.filter(
          (sizeId) => !existingSizeIds.has(sizeId),
        );

        // اگر تمام ترکیب‌ها قبلاً ثبت شده باشند
        if (newSizeIds.length === 0) {
          return {
            message: 'تمام ترکیب‌های انتخاب‌شده قبلاً ثبت شده‌اند.',
            createdCount: 0,
            skippedCount: uniqueSizeIds.length,
            createdVariants: [],
          };
        }

        const newVariants: ProductVariant[] = [];

        // ساخت Variantهای جدید
        for (const sizeId of newSizeIds) {
          let code = '';
          let isUnique = false;

          for (let attempt = 0; attempt < 10; attempt++) {
            code = `VAR-${randomBytes(6).toString('hex').toUpperCase()}`;

            const codeExists = await variantRepository.exists({
              where: { code },
            });

            if (!codeExists) {
              isUnique = true;
              break;
            }
          }

          if (!isUnique) {
            throw new ConflictException(
              'تولید کد یکتا برای مشخصات محصول موفق نشد.',
            );
          }

          const variant = variantRepository.create({
            productId,
            fabricType: null,
            colorId: dto.colorId,
            widthCm: null,
            sizeId,
            code,
            isActive: true,
          });

          newVariants.push(variant);
        }

        // ذخیره Variantهای جدید
        const savedVariants = await variantRepository.save(newVariants);

        return {
          message: 'مشخصات لباس با موفقیت ثبت شد.',
          createdCount: savedVariants.length,
          skippedCount: uniqueSizeIds.length - newSizeIds.length,
          createdVariants: savedVariants,
        };
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as any).driverError?.code === '23505'
      ) {
        throw new ConflictException(
          'یکی از ترکیب‌های رنگ و سایز قبلاً ثبت شده است.',
        );
      }

      throw error;
    }
  }

  async findAllVariants(userId: string, shopId: string, productId: string) {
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
      },
    });

    if (!product) {
      throw new NotFoundException('محصول مورد نظر پیدا نشد.');
    }

    const variantRepository = this.dataSource.getRepository(ProductVariant);

    const variants = await variantRepository.find({
      where: {
        productId,
      },
      relations: {
        color: true,
        size: true,
      },
      order: {
        id: 'ASC',
      },
    });

    return {
      productId,
      count: variants.length,
      variants: variants.map((variant) => ({
        id: variant.id,
        productId: variant.productId,

        fabricType: variant.fabricType,

        colorId: variant.colorId,
        color: variant.color
          ? {
              id: variant.color.id,
              name: variant.color.name,
              code: variant.color.code,
            }
          : null,

        widthCm: variant.widthCm,

        sizeId: variant.sizeId,
        size: variant.size
          ? {
              id: variant.size.id,
              name: variant.size.name,
              sortOrder: variant.size.sortOrder,
            }
          : null,

        code: variant.code,
        isActive: variant.isActive,
        createdAt: variant.createdAt,
        updatedAt: variant.updatedAt,
      })),
    };
  }

  async remove(
    userId: string,
    shopId: string,
    productId: string,
  ): Promise<{ message: string }> {
    validateIds({
      userId,
      shopId,
      productId,
    });

    await this.accessControlService.validateUserShopAccess(userId, shopId);

    return this.dataSource.transaction(async (manager) => {
      const productRepository = manager.getRepository(Product);

      // پیدا کردن محصول و قفل‌کردن رکورد برای جلوگیری از حذف هم‌زمان
      const product = await productRepository
        .createQueryBuilder('product')
        .setLock('pessimistic_write')
        .where('product.id = :productId', { productId })
        .andWhere('product.shopId = :shopId', { shopId })
        .getOne();

      if (!product) {
        throw new NotFoundException('محصول مورد نظر یافت نشد.');
      }

      // بررسی سابقه خرید
      const purchaseItems = await manager.query(
        `
      SELECT 1
      FROM "purchase_items"
      WHERE "product_id" = $1
      LIMIT 1
      `,
        [productId],
      );

      if (purchaseItems.length > 0) {
        throw new ConflictException(
          'این محصول در سابقه خرید استفاده شده است و حذف آن امکان‌پذیر نیست.',
        );
      }

      // بررسی سابقه تراکنش انبار
      const inventoryTransactions = await manager.query(
        `
      SELECT 1
      FROM "inventory_transactions"
      WHERE "product_id" = $1
      LIMIT 1
      `,
        [productId],
      );

      if (inventoryTransactions.length > 0) {
        throw new ConflictException(
          'این محصول دارای سابقه تراکنش انبار است و حذف آن امکان‌پذیر نیست.',
        );
      }

      // بررسی موجودی بیشتر از صفر
      const positiveInventories = await manager.query(
        `
      SELECT 1
      FROM "inventories"
      WHERE "product_id" = $1
      AND "quantity" > 0
      LIMIT 1
      `,
        [productId],
      );

      if (positiveInventories.length > 0) {
        throw new ConflictException(
          'این محصول دارای موجودی است و تا زمان صفر شدن موجودی حذف نمی‌شود.',
        );
      }

      // حذف رکوردهای موجودی صفر
      await manager.query(
        `
      DELETE FROM "inventories"
      WHERE "product_id" = $1
      AND "quantity" = 0
      `,
        [productId],
      );

      // حذف Variantها
      await manager.getRepository(ProductVariant).delete({
        productId,
      });

      // حذف محصول
      await productRepository.remove(product);

      return {
        message: 'محصول و مشخصات وابسته به آن با موفقیت حذف شدند.',
      };
    });
  }
}
