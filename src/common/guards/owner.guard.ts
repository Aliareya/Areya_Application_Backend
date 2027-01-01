import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  Store,
  StoreStatus,
  StoreCreationStatus,
} from '../../api/stores/entities/store.entity';

import { SystemRole } from '../../api/users/entities/user.entity';

@Injectable()
export class OwnerGuard implements CanActivate {
  constructor(
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    const user = request.user;

    if (!user) {
      throw new UnauthorizedException(
        'برای دسترسی ابتدا وارد حساب کاربری شوید.',
      );
    }

    if (user.systemRole !== SystemRole.OWNER) {
      throw new ForbiddenException(
        'فقط مالک فروشگاه اجازه دسترسی به این بخش را دارد.',
      );
    }

    const storeId = request.params?.storeId;

    if (typeof storeId !== 'string' || !/^[1-9]\d*$/.test(storeId)) {
      throw new BadRequestException('شناسه فروشگاه معتبر نیست.');
    }

    const store = await this.storeRepository.findOne({
      where: {
        id: storeId,
        ownerId: user.id,
      },
      select: {
        id: true,
        ownerId: true,
        status: true,
        creationStatus: true,
      },
    });

    if (!store) {
      throw new NotFoundException('فروشگاه پیدا نشد یا شما مالک آن نیستید.');
    }

    if (store.creationStatus !== StoreCreationStatus.APPROVED) {
      throw new ForbiddenException('فروشگاه هنوز تأیید نشده است.');
    }

    if (store.status !== StoreStatus.ACTIVE) {
      throw new ForbiddenException(
        'فروشگاه غیرفعال است و امکان دسترسی به این بخش وجود ندارد.',
      );
    }

    request.store = store;

    return true;
  }
}
