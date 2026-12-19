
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
import { CreateSalePaymentDto } from './create-sale-payment.dto';

export class CreateSaleDto {
  @IsOptional()
  @IsString({ message: 'شناسه مشتری معتبر نیست.' })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه مشتری معتبر نیست.',
  })
  customerId?: string;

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

  @IsArray({ message: 'اقلام فروش باید به شکل فهرست ارسال شوند.' })
  @ArrayMinSize(1, {
    message: 'حداقل یک قلم محصول برای فروش ضروری است.',
  })
  @ValidateNested({ each: true })
  @Type(() => CreateSaleItemDto)
  items!: CreateSaleItemDto[];

  @IsOptional()
  @IsArray({ message: 'پرداخت‌ها باید به شکل فهرست ارسال شوند.' })
  @ValidateNested({ each: true })
  @Type(() => CreateSalePaymentDto)
  payments?: CreateSalePaymentDto[];
}
