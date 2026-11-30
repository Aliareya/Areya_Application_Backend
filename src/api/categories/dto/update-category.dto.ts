import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateCategoryDto {
  // نام دسته‌بندی
  @IsOptional()
  @IsString({
    message: 'نام دسته‌بندی باید به شکل متن باشد.',
  })
  @MinLength(2, {
    message: 'نام دسته‌بندی باید حداقل ۲ حرف باشد.',
  })
  @MaxLength(100, {
    message: 'نام دسته‌بندی نباید بیشتر از ۱۰۰ حرف باشد.',
  })
  name?: string;

  // توضیحات
  @IsOptional()
  @IsString({
    message: 'توضیحات باید به شکل متن باشد.',
  })
  @MaxLength(500, {
    message: 'توضیحات نباید بیشتر از ۵۰۰ حرف باشد.',
  })
  description?: string;
}
