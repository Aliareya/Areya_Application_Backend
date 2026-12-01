import {
  IsString,
  IsEnum,
  IsOptional,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';

import { ProductType } from '../enums/product-type.enum';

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

  // واحد پایه؛ فقط برای خرج‌کار الزامی است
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
}
