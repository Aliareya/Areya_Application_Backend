import { IsOptional, IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class UpdateWarehouseDto {
  @IsOptional()
  @IsString({
    message: 'نام انبار باید متن باشد.',
  })
  @IsNotEmpty({
    message: 'نام انبار نمی‌تواند خالی باشد.',
  })
  @MaxLength(150, {
    message: 'نام انبار نمی‌تواند بیشتر از ۱۵۰ حرف باشد.',
  })
  name?: string;

  @IsOptional()
  @IsString({
    message: 'آدرس انبار باید متن باشد.',
  })
  address?: string;

  @IsOptional()
  @IsString({
    message: 'توضیحات باید متن باشد.',
  })
  description?: string;
}
