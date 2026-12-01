import {
  IsString,
  IsOptional,
  Matches,
  MaxLength,
  IsNumber,
  IsPositive,
} from 'class-validator';

import { Type } from 'class-transformer';

export class CreateFabricVariantDto {
  // نوع پارچه
  @IsString({
    message: 'نوع پارچه باید به‌صورت متن وارد شود.',
  })
  @Matches(/\S/, {
    message: 'نوع پارچه نمی‌تواند خالی باشد.',
  })
  @MaxLength(100, {
    message: 'نوع پارچه نمی‌تواند بیشتر از ۱۰۰ حرف باشد.',
  })
  fabricType!: string;

  // شناسه رنگ
  @IsOptional()
  @IsString({
    message: 'شناسه رنگ باید به‌صورت متن ارسال شود.',
  })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه رنگ معتبر نیست.',
  })
  colorId?: string;

  // عرض پارچه
  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    {
      message: 'عرض پارچه باید عددی معتبر با حداکثر دو رقم اعشار باشد.',
    },
  )
  @IsPositive({
    message: 'عرض پارچه باید بیشتر از صفر باشد.',
  })
  widthCm?: number;
}
