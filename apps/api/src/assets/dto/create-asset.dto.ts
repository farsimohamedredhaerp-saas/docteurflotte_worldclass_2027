import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
} from 'class-validator';
import {
  AssetCategory,
  CreateAssetDto as ICreateAssetDto,
  MeterType,
} from '@docteurflotte/contracts';

export class CreateAssetDto implements ICreateAssetDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  code: string;

  @IsEnum(AssetCategory)
  category: AssetCategory;

  @IsString()
  @IsOptional()
  brand?: string;

  @IsString()
  @IsOptional()
  model?: string;

  @IsNumber()
  @IsOptional()
  year?: number;

  @IsEnum(MeterType)
  primaryMeterType: MeterType;

  @IsNumber()
  @Min(0)
  initialMeterValue: number;

  @IsNumber()
  @Min(1)
  @IsOptional()
  maintenanceIntervalValue?: number;

  @IsUUID()
  @IsOptional()
  telematicsDeviceId?: string;

  @IsString()
  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{5,32}$/, {
    message: "L'IMEI / identifiant unique doit contenir 5 à 32 caractères alphanumériques.",
  })
  telematicsImei?: string;

  @IsString()
  @IsOptional()
  telematicsDeviceName?: string;

  @IsString()
  @IsOptional()
  telematicsDeviceModel?: string;

  @IsBoolean()
  @IsOptional()
  syncToGateways?: boolean;
}
