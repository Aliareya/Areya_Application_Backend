
import {
  IsString,
  Matches,
  IsNumber,
  Min,
  IsOptional,
} from 'class-validator';

import { Type } from 'class-transformer';

export class CreateSaleItemDto {
  @IsString({ message: 'شناسه محصول معتبر نیست.' })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه محصول معتبر نیست.',
  })
  productId!: string;

  @IsOptional()
  @IsString({ message: 'شناسه تنوع محصول معتبر نیست.' })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه تنوع محصول معتبر نیست.',
  })
  variantId?: string;

  @IsString({ message: 'شناسه واحد اندازه‌گیری معتبر نیست.' })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه واحد اندازه‌گیری معتبر نیست.',
  })
  unitId!: string;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 3 },
    { message: 'مقدار فروش باید یک عدد معتبر با حداکثر سه رقم اعشار باشد.' },
  )
  @Min(0.001, {
    message: 'مقدار فروش باید بیشتر از صفر باشد.',
  })
  quantity!: number;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'قیمت فی واحد باید یک عدد معتبر با حداکثر دو رقم اعشار باشد.' },
  )
  @Min(0, {
    message: 'قیمت فی واحد نمی‌تواند منفی باشد.',
  })
  unitPrice!: number;
}
