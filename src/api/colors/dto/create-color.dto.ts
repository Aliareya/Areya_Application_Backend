import { IsNotEmpty, IsString, MaxLength, Matches } from 'class-validator';

export class CreateColorDto {
  @IsString()
  @IsNotEmpty({ message: 'نام رنگ را وارد کنید' })
  @MaxLength(50, {
    message: 'نام رنگ نمی‌تواند بیشتر از ۵۰ حرف باشد',
  })
  name!: string;

  @IsString()
  @IsNotEmpty({ message: 'کد رنگ را وارد کنید' })
  @MaxLength(20, {
    message: 'کد رنگ نمی‌تواند بیشتر از ۲۰ حرف باشد',
  })
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'کد رنگ باید به شکل HEX مانند #FF0000 باشد',
  })
  code!: string;
}
