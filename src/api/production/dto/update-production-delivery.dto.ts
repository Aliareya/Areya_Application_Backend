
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

import {
  CreateProductionDeliveryItemDto,
} from './create-production-delivery.dto';

// ویرایش تحویل تولید
export class UpdateProductionDeliveryDto {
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
}
