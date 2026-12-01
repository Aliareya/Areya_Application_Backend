import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { WarehouseType } from '../enums/warehouse-type.enum';

export class CreateWarehouseDto {
  @IsEnum(WarehouseType, {
    message: 'نوع انبار انتخاب‌شده معتبر نیست.',
  })
  warehouseType!: WarehouseType;

  @IsString({
    message: 'نام انبار باید متن باشد.',
  })
  @IsNotEmpty({
    message: 'نام انبار الزامی است.',
  })
  @MaxLength(150, {
    message: 'نام انبار نمی‌تواند بیشتر از ۱۵۰ حرف باشد.',
  })
  name!: string;

  @IsOptional()
  @IsString({
    message: 'آدرس انبار باید متن باشد.',
  })
  address?: string;

  @IsOptional()
  @IsString({
    message: 'توضیحات باید متن باشد.',
  })
  description?: string;
}
