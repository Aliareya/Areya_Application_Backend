import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

import { ProductType } from '../../products/enums/product-type.enum';

export class CreateCategoryDto {
  // نوع محصول
  @IsEnum(ProductType, {
    message: 'نوع محصول انتخاب‌شده معتبر نیست.',
  })
  @IsNotEmpty({
    message: 'انتخاب نوع محصول الزامی است.',
  })
  productType!: ProductType;

  // نام دسته‌بندی
  @IsString({
    message: 'نام دسته‌بندی باید به شکل متن باشد.',
  })
  @IsNotEmpty({
    message: 'وارد کردن نام دسته‌بندی الزامی است.',
  })
  @MinLength(2, {
    message: 'نام دسته‌بندی باید حداقل ۲ حرف باشد.',
  })
  @MaxLength(100, {
    message: 'نام دسته‌بندی نباید بیشتر از ۱۰۰ حرف باشد.',
  })
  name!: string;

  // توضیحات
  @IsOptional()
  @IsString({
    message: 'توضیحات باید به شکل متن باشد.',
  })
  @MaxLength(500, {
    message: 'توضیحات نباید بیشتر از ۵۰۰ حرف باشد.',
  })
  description?: string;
}
