import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CarsService } from './cars.service';
import { CreateCarDto, UpdateCarDto, FindAllCarsDto } from './dto';
import { UserRole } from '@prisma/client';
import { RolesGuard } from 'src/auth/guards';
import { CurrentUser, Roles } from 'src/auth/decorators';
import { DocumentsService } from 'src/documents/documents.service';
import { UserAgent } from 'src/common/decorators/user-agent.decorator';
import { IpAddress } from 'src/common/decorators/ip-address.decorator';

@Controller('cars')
@UseGuards(RolesGuard)
export class CarsController {
  constructor(
    private readonly carsService: CarsService,
    private readonly documentsService: DocumentsService,
  ) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findAll(@Query() query: FindAllCarsDto) {
    return this.carsService.findAll(query);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findOne(@Param('id') id: string) {
    return this.carsService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  create(
    @Body() createCarDto: CreateCarDto,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    return this.carsService.create(createCarDto, userId, ipAddress, userAgent);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  update(
    @Param('id') id: string,
    @Body() updateCarDto: UpdateCarDto,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    return this.carsService.update(
      id,
      updateCarDto,
      userId,
      ipAddress,
      userAgent,
    );
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    return this.carsService.remove(id, userId, ipAddress, userAgent);
  }

  @Get(':id/insurance')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  getCarInsurance(@Param('id') id: string) {
    return this.documentsService.getCarInsurance(id);
  }
}
