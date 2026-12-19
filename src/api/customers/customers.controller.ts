import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
  ParseBoolPipe,
  BadRequestException,
} from '@nestjs/common';

import { CustomersService } from './customers.service';

import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

import { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorator/roles.decorator';
import { SystemRole } from '../users/entities/user.entity';


@Controller('shops/:shopId/customers')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  // Create customer
  @Post()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  create(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Body() dto: CreateCustomerDto,
  ) {
    return this.customersService.create(req.user.id, shopId, dto);
  }

  // Get all customers
  @Get()
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  findAll(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe)
    page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe)
    limit: number,
    @Query('search') search?: string,
    @Query('isActive') isActive?: string,
  ) {
    let activeFilter: boolean | undefined;

    if (isActive !== undefined) {
      if (isActive !== 'true' && isActive !== 'false') {
        throw new BadRequestException('مقدار وضعیت فعال بودن معتبر نیست.');
      }

      activeFilter = isActive === 'true';
    }

    return this.customersService.findAll(
      req.user.id,
      shopId,
      page,
      limit,
      search,
      activeFilter,
    );
  }

  // Get one customer
  @Get(':customerId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('customerId') customerId: string,
  ) {
    return this.customersService.findOne(req.user.id, shopId, customerId);
  }

  // Update customer
  @Patch(':customerId')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  update(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('customerId') customerId: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.customersService.update(req.user.id, shopId, customerId, dto);
  }

  // Deactivate customer
  @Patch(':customerId/deactivate')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  deactivate(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('customerId') customerId: string,
  ) {
    return this.customersService.deactivate(req.user.id, shopId, customerId);
  }

  // Activate customer
  @Patch(':customerId/activate')
  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  activate(
    @Req() req: AuthenticatedRequest,
    @Param('shopId') shopId: string,
    @Param('customerId') customerId: string,
  ) {
    return this.customersService.activate(req.user.id, shopId, customerId);
  }
}
