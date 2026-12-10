
import {
  IsString,
  IsOptional,
  IsArray,
  IsNumber,
  Min,
  MaxLength,
  Matches,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateProductVariantInputDto {
  // برای پارچه
  @IsOptional()
  @IsString({
    message: 'نوع پارچه باید متن باشد.',
  })
  @MaxLength(100, {
    message: 'نوع پارچه نمی‌تواند بیشتر از ۱۰۰ حرف باشد.',
  })
  fabricType?: string;

  // رنگ؛ برای لباس آماده الزامی است
  @IsOptional()
  @IsString({
    message: 'شناسه رنگ باید متن باشد.',
  })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه رنگ معتبر نیست.',
  })
  colorId?: string;

  // عرض پارچه به سانتی‌متر
  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'عرض پارچه باید عدد معتبر باشد.' },
  )
  @Min(0.01, {
    message: 'عرض پارچه باید بیشتر از صفر باشد.',
  })
  widthCm?: number;

  // سایزها؛ برای لباس آماده
  @IsOptional()
  @IsArray({
    message: 'لیست سایزها باید آرایه باشد.',
  })
  @IsString({
    each: true,
    message: 'شناسه هر سایز باید متن باشد.',
  })
  @Matches(/^[1-9]\d*$/, {
    each: true,
    message: 'یکی از شناسه‌های سایز معتبر نیست.',
  })
  sizeIds?: string[];
}
