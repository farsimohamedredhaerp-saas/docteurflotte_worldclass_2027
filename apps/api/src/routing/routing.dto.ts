import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class GeoPointDto {
  @IsNumber()
  @Min(18.5)
  @Max(37.6)
  lat!: number;

  @IsNumber()
  @Min(-9.0)
  @Max(12.5)
  lon!: number;

  @IsOptional()
  @IsNumber()
  time?: number;
}

export class TruckOptionsDto {
  @IsOptional()
  @IsNumber()
  @Min(1.2)
  @Max(5.5)
  heightM?: number;

  @IsOptional()
  @IsNumber()
  @Min(1.2)
  @Max(4.0)
  widthM?: number;

  @IsOptional()
  @IsNumber()
  @Min(3.0)
  @Max(28.0)
  lengthM?: number;

  @IsOptional()
  @IsNumber()
  @Min(1.0)
  @Max(120.0)
  weightTons?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(20.0)
  axleLoadTons?: number;

  @IsOptional()
  @IsNumber()
  @Min(2)
  @Max(12)
  axleCount?: number;

  @IsOptional()
  @IsBoolean()
  hazmat?: boolean;

  @IsOptional()
  @IsBoolean()
  excludeUnpaved?: boolean;
}

export class ComputeTruckRouteDto {
  @ValidateNested()
  @Type(() => GeoPointDto)
  origin!: GeoPointDto;

  @ValidateNested()
  @Type(() => GeoPointDto)
  destination!: GeoPointDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GeoPointDto)
  waypoints?: GeoPointDto[];

  @IsOptional()
  @IsIn(['truck', 'auto'])
  costing?: 'truck' | 'auto';

  @IsOptional()
  @ValidateNested()
  @Type(() => TruckOptionsDto)
  truckOptions?: TruckOptionsDto;

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  excludePolygonsGeoJson?: Record<string, unknown>[];

  @IsOptional()
  @IsIn(['fr-FR', 'ar', 'en-US'])
  language?: 'fr-FR' | 'ar' | 'en-US';

  @IsOptional()
  @IsBoolean()
  includeElevationProfile?: boolean;
}

export class ElevationProfileRequestDto {
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => GeoPointDto)
  points!: GeoPointDto[];
}

export class TraceRouteRequestDto {
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => GeoPointDto)
  shape!: GeoPointDto[];

  @IsOptional()
  @IsIn(['truck', 'auto'])
  costing?: 'truck' | 'auto';
}

export class MatrixRequestDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GeoPointDto)
  sources!: GeoPointDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GeoPointDto)
  targets!: GeoPointDto[];

  @IsOptional()
  @IsIn(['truck', 'auto'])
  costing?: 'truck' | 'auto';
}

