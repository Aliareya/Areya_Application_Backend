import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsDateString,
  IsString,
  MaxLength,
  Min,
  Max,
} from 'class-validator';

import { PaymentMethod } from '../enums/payment-method.enum';

export class CreateSaleRefundDto {
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'مبلغ بازپرداخت باید حداکثر دو رقم اعشاری داشته باشد.' },
  )
  @Min(0.01, {
    message: 'مبلغ بازپرداخت باید بیشتر از صفر باشد.',
  })
  @Max(999999999999.99, {
    message: 'مبلغ بازپرداخت بیش از حد مجاز است.',
  })
  amount!: number;

  @IsEnum(PaymentMethod, {
    message: 'روش بازپرداخت معتبر نیست.',
  })
  paymentMethod!: PaymentMethod;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'تاریخ بازپرداخت معتبر نیست.' },
  )
  refundDate?: string;

  @IsOptional()
  @IsString({
    message: 'توضیحات باید متن باشد.',
  })
  @MaxLength(1000, {
    message: 'توضیحات نمی‌تواند بیشتر از ۱۰۰۰ حرف باشد.',
  })
  notes?: string;
}