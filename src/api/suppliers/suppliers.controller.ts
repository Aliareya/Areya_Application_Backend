import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { SuppliersService } from './suppliers.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Permissions } from '../../common/decorator/permissions.decorator';
import { SystemRole } from '../users/entities/user.entity';
import { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';
import { Roles } from '../../common/decorator/roles.decorator';
import { SupplierCategory } from './enums/suppliers.enum';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('shops/:shopID/suppliers')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Permissions('suppliers.create')
  @Post()
  create(
    @Req() req: AuthenticatedRequest,
    @Param('shopID') shopID: string,
    @Body() createSupplierDto: CreateSupplierDto,
  ) {
    const userID = req?.user.id;
    return this.suppliersService.create(userID, shopID, createSupplierDto);
  }

  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('suppliers.read')
  @Get()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Param('shopID') shopID: string,
    @Query('category') category?: SupplierCategory,
  ) {
    const userID = req.user.id;
    const userRole = req.user.systemRole;

    return this.suppliersService.findAll(userID, userRole, shopID, category);
  }

  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('suppliers.read')
  @Get(':id')
  findOne(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Param('shopID') shopID: string,
  ) {
    const userID = req?.user.id;
    return this.suppliersService.findOne(userID, shopID, id);
  }

  @Patch(':id')
  @Permissions('suppliers.update')
  update(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Param('shopID') shopID: string,
    @Body() updateSupplierDto: UpdateSupplierDto,
  ) {
    const userID = req?.user.id;
    return this.suppliersService.update(userID, shopID, id, updateSupplierDto);
  }

  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('suppliers.update')
  @Patch(':id/activate')
  activate(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Param('shopID') shopID: string,
  ) {
    const userID = req.user.id;
    return this.suppliersService.activate(userID, shopID, id);
  }

  @Roles(SystemRole.OWNER, SystemRole.EMPLOYEE)
  @Permissions('suppliers.update')
  @Patch(':id/deactivate')
  deactivate(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Param('shopID') shopID: string,
  ) {
    const userID = req.user.id;
    return this.suppliersService.deactivate(userID, shopID, id);
  }
}
