
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

import { PurchasePaymentMethod } from '../entities/purchase-payment.entity';

export class CreatePurchasePaymentDto {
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
