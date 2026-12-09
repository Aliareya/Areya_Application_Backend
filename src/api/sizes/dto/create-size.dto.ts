import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsInt,
  Min,
  IsOptional,
  IsObject,
  ValidateNested,
  IsNumber,
  IsPositive,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SizeMeasurementsDto {
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'دور سینه باید عدد باشد.' })
  @IsPositive({ message: 'دور سینه باید بیشتر از صفر باشد.' })
  chestCm?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'دور کمر باید عدد باشد.' })
  @IsPositive({ message: 'دور کمر باید بیشتر از صفر باشد.' })
  waistCm?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'قد لباس باید عدد باشد.' })
  @IsPositive({ message: 'قد لباس باید بیشتر از صفر باشد.' })
  garmentLengthCm?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'قد آستین باید عدد باشد.' })
  @IsPositive({ message: 'قد آستین باید بیشتر از صفر باشد.' })
  sleeveLengthCm?: number;
}

export class CreateSizeDto {
  @IsString({ message: 'نام سایز باید متن باشد.' })
  @IsNotEmpty({ message: 'نام سایز را وارد کنید.' })
  @MaxLength(30, {
    message: 'نام سایز نمی‌تواند بیشتر از ۳۰ حرف باشد.',
  })
  name!: string;

  @IsOptional()
  @IsInt({ message: 'ترتیب نمایش باید عدد صحیح باشد.' })
  @Min(0, { message: 'ترتیب نمایش نمی‌تواند منفی باشد.' })
  sortOrder?: number;

  @IsOptional()
  @IsObject({ message: 'مشخصات اندازه باید به‌شکل آبجکت باشد.' })
  @ValidateNested()
  @Type(() => SizeMeasurementsDto)
  measurements?: SizeMeasurementsDto;
}
