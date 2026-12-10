
import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
  ArrayMinSize,
  IsEnum,
} from 'class-validator';

import { Type } from 'class-transformer';

import { PurchasePaymentMethod } from '../entities/purchase-payment.entity';
import { PurchaseType } from '../entities/purchase.entity';

class CreatePurchaseItemDto {
  @IsString()
  @Matches(/^[1-9]\d*$/)
  productId!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[1-9]\d*$/)
  variantId?: string | null;

  @IsString()
  @Matches(/^[1-9]\d*$/)
  unitId!: string;

  @IsString()
  @Matches(/^(?:\d+)(?:\.\d{1,3})?$/)
  quantity!: string;

  @IsString()
  @Matches(/^(?:\d+)(?:\.\d{1,2})?$/)
  unitPrice!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

class CreatePurchasePaymentDto {
  @IsString()
  @Matches(/^(?:\d+)(?:\.\d{1,2})?$/)
  amount!: string;

  @IsEnum(PurchasePaymentMethod)
  paymentMethod!: PurchasePaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  referenceNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class CreatePurchaseDto {
  @IsEnum(PurchaseType, {
    message: 'نوع خرید معتبر نیست.',
  })
  purchaseType!: PurchaseType;

  @IsString()
  @Matches(/^[1-9]\d*$/)
  warehouseId!: string;

  @IsString()
  @Matches(/^[1-9]\d*$/)
  supplierId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  supplierInvoiceNumber?: string | null;

  @IsDateString()
  purchaseDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreatePurchaseItemDto)
  items!: CreatePurchaseItemDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePurchasePaymentDto)
  initialPayment?: CreatePurchasePaymentDto;
}
