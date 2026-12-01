import {
  IsArray,
  IsString,
  Matches,
  ArrayMinSize,
  ArrayUnique,
} from 'class-validator';

export class CreateProductVariantDto {
  // شناسه رنگ
  @IsString({
    message: 'شناسه رنگ باید به‌صورت متن ارسال شود.',
  })
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه رنگ معتبر نیست.',
  })
  colorId!: string;

  // شناسه سایزها
  @IsArray({
    message: 'سایزها باید به‌صورت فهرست ارسال شوند.',
  })
  @ArrayMinSize(1, {
    message: 'برای هر رنگ، حداقل یک سایز باید انتخاب شود.',
  })
  @ArrayUnique({
    message: 'یک سایز را نمی‌توانید چند بار انتخاب کنید.',
  })
  @IsString({
    each: true,
    message: 'شناسه هر سایز باید به‌صورت متن باشد.',
  })
  @Matches(/^[1-9]\d*$/, {
    each: true,
    message: 'یکی از شناسه‌های سایز معتبر نیست.',
  })
  sizeIds!: string[];
}
