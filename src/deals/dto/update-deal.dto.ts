import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateDealDto } from './create-deal.dto';

const UpdateableDealDto = OmitType(CreateDealDto, [
  'clientId',
  'carId',
] as const);

export class UpdateDealDto extends PartialType(UpdateableDealDto) {}
