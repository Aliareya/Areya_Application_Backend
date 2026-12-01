import {
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
} from 'class-validator';

export class CreateInventoryOutDto {
  @IsString()
  @IsNotEmpty({ message: 'شناسه انبار الزامی است.' })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه انبار معتبر نیست.',
  })
  warehouseId!: string;

  @IsString()
  @IsNotEmpty({ message: 'شناسه محصول الزامی است.' })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه محصول معتبر نیست.',
  })
  productId!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه مشخصات محصول معتبر نیست.',
  })
  variantId?: string;

  @IsString()
  @IsNotEmpty({ message: 'شناسه واحد اندازه‌گیری الزامی است.' })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه واحد اندازه‌گیری معتبر نیست.',
  })
  unitId!: string;

  @IsNumberString(
    {},
    {
      message: 'مقدار خروج باید یک عدد معتبر باشد.',
    },
  )
  @Matches(/^(?!0+(?:\.0{1,3})?$)\d+(?:\.\d{1,3})?$/, {
    message: 'مقدار خروج باید بیشتر از صفر و حداکثر دارای سه رقم اعشار باشد.',
  })
  quantity!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000, {
    message: 'توضیحات نباید بیشتر از ۱۰۰۰ حرف باشد.',
  })
  notes?: string;
}
