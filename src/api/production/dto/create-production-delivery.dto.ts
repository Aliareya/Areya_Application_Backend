
import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';

import { Type } from 'class-transformer';

// مواد مصرف‌شده
export class CreateProductionDeliveryMaterialDto {
  @IsString()
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه محصول معتبر نیست.',
  })
  productId!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه مشخصات محصول معتبر نیست.',
  })
  variantId?: string | null;

  @IsString()
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه واحد اندازه‌گیری معتبر نیست.',
  })
  unitId!: string;

  @IsString()
  @Matches(/^\d+(\.\d{1,3})?$/, {
    message: 'مقدار مصرف باید بیشتر از صفر و حداکثر سه رقم اعشار داشته باشد.',
  })
  quantity!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

// لباس‌های تحویل‌شده
export class CreateProductionDeliveryItemDto {
  @IsString()
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه محصول لباس معتبر نیست.',
  })
  productId!: string;

  @IsString()
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه رنگ و سایز معتبر نیست.',
  })
  variantId!: string;

  @IsString()
  @Matches(/^\d+(\.\d{1,3})?$/, {
    message: 'تعداد لباس باید بیشتر از صفر و حداکثر سه رقم اعشار داشته باشد.',
  })
  quantity!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

// ثبت تحویل کارگاه
export class CreateProductionDeliveryDto {
  @IsDateString(
    {},
    {
      message: 'تاریخ تحویل معتبر نیست.',
    },
  )
  deliveryDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @IsArray()
  @ArrayMinSize(1, {
    message: 'حداقل یک نوع لباس باید ثبت شود.',
  })
  @ValidateNested({ each: true })
  @Type(() => CreateProductionDeliveryItemDto)
  items!: CreateProductionDeliveryItemDto[];

  @IsArray()
  @ArrayMinSize(1, {
    message: 'حداقل یک قلم مواد مصرف‌شده باید ثبت شود.',
  })
  @ValidateNested({ each: true })
  @Type(() => CreateProductionDeliveryMaterialDto)
  materials!: CreateProductionDeliveryMaterialDto[];
}
