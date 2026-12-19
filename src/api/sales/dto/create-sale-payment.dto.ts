
import {
  IsNumber,
  Min,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  IsDateString,
} from 'class-validator';

import { Type } from 'class-transformer';

import { PaymentMethod } from '../enums/payment-method.enum';

export class CreateSalePaymentDto {
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'مبلغ پرداخت باید یک عدد معتبر با حداکثر دو رقم اعشار باشد.' },
  )
  @Min(0.01, {
    message: 'مبلغ پرداخت باید بیشتر از صفر باشد.',
  })
  amount!: number;

  @IsEnum(PaymentMethod, {
    message: 'روش پرداخت معتبر نیست.',
  })
  paymentMethod!: PaymentMethod;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'تاریخ پرداخت معتبر نیست.' },
  )
  paymentDate?: string;

  @IsOptional()
  @IsString({ message: 'یادداشت باید متن باشد.' })
  @MaxLength(1000, {
    message: 'یادداشت نمی‌تواند بیشتر از ۱۰۰۰ حرف باشد.',
  })
  notes?: string;
}
