import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateDealDto } from './create-deal.dto';
import { DealInvestorItemDto } from './deal-investor.dto';
import { Type } from 'class-transformer';
import { IsArray, IsOptional, ValidateNested } from 'class-validator';

const UpdateableDealDto = OmitType(CreateDealDto, [
  'clientId',
  'carId',
] as const);

export class UpdateDealDto extends PartialType(UpdateableDealDto) {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DealInvestorItemDto)
  investors?: DealInvestorItemDto[];
}
