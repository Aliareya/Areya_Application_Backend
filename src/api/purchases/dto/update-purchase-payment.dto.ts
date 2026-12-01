import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  IsDateString,
} from 'class-validator';

import { PurchasePaymentMethod } from '../entities/purchase-payment.entity';

export class UpdatePurchasePaymentDto {
  @IsOptional()
  @IsString()
  @Matches(/^(?:[1-9]\d*)(?:\.\d{1,2})?$/)
  amount?: string;

  @IsOptional()
  @IsEnum(PurchasePaymentMethod)
  paymentMethod?: PurchasePaymentMethod;

  @IsOptional()
  @IsDateString()
  paymentDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  referenceNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}
