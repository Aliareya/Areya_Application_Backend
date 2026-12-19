
import {
  IsString,
  Matches,
  IsOptional,
  IsDateString,
  IsArray,
  ArrayMinSize,
  ValidateNested,
  MaxLength,
} from 'class-validator';

import { Type } from 'class-transformer';

import { CreateSaleItemDto } from './create-sale-item.dto';

export class UpdateSaleDto {
  @IsOptional()
  @IsString({ message: 'شناسه مشتری معتبر نیست.' })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه مشتری معتبر نیست.',
  })
  customerId?: string | null;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'تاریخ فروش معتبر نیست.' },
  )
  saleDate?: string;

  @IsOptional()
  @IsString({ message: 'یادداشت باید متن باشد.' })
  @MaxLength(1000, {
    message: 'یادداشت نمی‌تواند بیشتر از ۱۰۰۰ حرف باشد.',
  })
  notes?: string;

  @IsOptional()
  @IsArray({
    message: 'اقلام فروش باید به شکل فهرست ارسال شوند.',
  })
  @ArrayMinSize(1, {
    message: 'حداقل یک قلم محصول برای فروش ضروری است.',
  })
  @ValidateNested({ each: true })
  @Type(() => CreateSaleItemDto)
  items?: CreateSaleItemDto[];
}
