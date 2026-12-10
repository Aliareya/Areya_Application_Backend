
import {
  IsString,
  IsEnum,
  IsOptional,
  IsArray,
  ValidateNested,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';

import { Type } from 'class-transformer';

import { ProductType } from '../enums/product-type.enum';
import { CreateProductVariantInputDto } from './create-product-variant-input.dto';

export class CreateProductDto {
  @IsEnum(ProductType, {
    message: 'نوع محصول انتخاب‌شده معتبر نیست.',
  })
  productType!: ProductType;

  @IsString({
    message: 'شناسه دسته‌بندی باید به‌صورت متن ارسال شود.',
  })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه دسته‌بندی معتبر نیست.',
  })
  categoryId!: string;

  @IsOptional()
  @IsString({
    message: 'شناسه واحد اندازه‌گیری باید به‌صورت متن ارسال شود.',
  })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه واحد اندازه‌گیری معتبر نیست.',
  })
  baseUnitId?: string;

  @IsString({
    message: 'نام محصول باید به‌صورت متن وارد شود.',
  })
  @MinLength(2, {
    message: 'نام محصول باید حداقل ۲ حرف باشد.',
  })
  @MaxLength(150, {
    message: 'نام محصول نمی‌تواند بیشتر از ۱۵۰ حرف باشد.',
  })
  name!: string;

  @IsOptional()
  @IsString({
    message: 'توضیحات محصول باید به‌صورت متن وارد شود.',
  })
  description?: string;

  // مشخصات اختیاری Variantها
  @IsOptional()
  @IsArray({
    message: 'مشخصات تنوع محصولات باید به‌صورت آرایه ارسال شود.',
  })
  @ValidateNested({ each: true })
  @Type(() => CreateProductVariantInputDto)
  variants?: CreateProductVariantInputDto[];
}
