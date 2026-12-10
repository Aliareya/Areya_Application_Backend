import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumberString,
  MaxLength,
} from 'class-validator';

export class CreatePurchaseItemDto {
  @IsString({ message: 'شناسه محصول باید متن باشد.' })
  @IsNotEmpty({ message: 'محصول را انتخاب کنید.' })
  productId!: string;

  @IsOptional()
  @IsString({ message: 'شناسه مشخصات محصول معتبر نیست.' })
  variantId?: string;

  @IsString({ message: 'شناسه واحد اندازه‌گیری معتبر نیست.' })
  @IsNotEmpty({ message: 'واحد اندازه‌گیری را انتخاب کنید.' })
  unitId!: string;

  @IsNumberString(
    {},
    {
      message: 'مقدار خرید باید عدد معتبر باشد.',
    },
  )
  quantity!: string;

  @IsNumberString(
    {},
    {
      message: 'قیمت هر واحد باید عدد معتبر باشد.',
    },
  )
  unitPrice!: string;

  @IsOptional()
  @IsString({ message: 'توضیحات باید متن باشد.' })
  @MaxLength(1000, {
    message: 'توضیحات نمی‌تواند بیشتر از ۱۰۰۰ حرف باشد.',
  })
  notes?: string;
}
