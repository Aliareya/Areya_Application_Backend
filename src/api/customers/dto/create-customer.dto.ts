import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateCustomerDto {
  @IsString({ message: 'نام مشتری باید متن باشد.' })
  @IsNotEmpty({ message: 'نام مشتری الزامی است.' })
  @MaxLength(150, {
    message: 'نام مشتری نمی‌تواند بیشتر از ۱۵۰ حرف باشد.',
  })
  name!: string;

  @IsString({ message: 'شماره تماس باید متن باشد.' })
  @IsNotEmpty({ message: 'شماره تماس الزامی است.' })
  @MaxLength(30, {
    message: 'شماره تماس نمی‌تواند بیشتر از ۳۰ حرف باشد.',
  })
  phone!: string;

  @IsOptional()
  @IsString({ message: 'ایمیل باید متن باشد.' })
  @IsEmail({}, { message: 'آدرس ایمیل معتبر نیست.' })
  @MaxLength(150, {
    message: 'ایمیل نمی‌تواند بیشتر از ۱۵۰ حرف باشد.',
  })
  email?: string;

  @IsOptional()
  @IsString({ message: 'آدرس باید متن باشد.' })
  address?: string;

  @IsOptional()
  @IsString({ message: 'یادداشت باید متن باشد.' })
  notes?: string;
}
