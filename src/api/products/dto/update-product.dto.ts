import {
  IsString,
  MinLength,
  MaxLength,
  Matches,
  ValidateIf,
} from 'class-validator';

export class UpdateProductDto {
  // نام محصول
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString({
    message: 'نام محصول باید به‌صورت متن وارد شود.',
  })
  @MinLength(2, {
    message: 'نام محصول باید حداقل ۲ حرف باشد.',
  })
  @MaxLength(150, {
    message: 'نام محصول نمی‌تواند بیشتر از ۱۵۰ حرف باشد.',
  })
  name?: string;

  // توضیحات محصول
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString({
    message: 'توضیحات محصول باید به‌صورت متن وارد شود.',
  })
  description?: string;

  // شناسه دسته‌بندی
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString({
    message: 'شناسه دسته‌بندی باید به‌صورت متن ارسال شود.',
  })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه دسته‌بندی معتبر نیست.',
  })
  categoryId?: string;
}
