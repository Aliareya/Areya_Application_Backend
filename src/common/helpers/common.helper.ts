import { BadRequestException } from '@nestjs/common';

export function validateIds(ids: Record<string, string>): void {
  for (const [name, value] of Object.entries(ids)) {
    if (!/^[1-9]\d*$/.test(value)) {
      throw new BadRequestException(`شناسه ${name} معتبر نیست.`);
    }
  }
}
