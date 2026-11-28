import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdateGatewayConfigDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  endpoint_url?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(65535)
  api_port?: number;

  @IsOptional()
  @IsString()
  protocol_ports?: string;

  @IsOptional()
  @IsIn(['HEALTHY', 'DEGRADED', 'DOWN'])
  health_status?: 'HEALTHY' | 'DEGRADED' | 'DOWN';

  @IsOptional()
  @IsBoolean()
  is_active_gateway?: boolean;

  @IsOptional()
  @IsBoolean()
  ingestion_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  can_decoding_enabled?: boolean;

  @IsOptional()
  @IsIn(['GPS_ONLY', 'GPS_AND_CAN', 'CAN_PASSIVE'])
  ingestion_mode?: 'GPS_ONLY' | 'GPS_AND_CAN' | 'CAN_PASSIVE';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supported_vehicle_profiles?: string[];

  @IsOptional()
  @IsString()
  webhook_token?: string;

  @IsOptional()
  @IsBoolean()
  generate_webhook_token?: boolean;

  @IsOptional()
  @IsBoolean()
  clear_webhook_token?: boolean;

  @IsOptional()
  @IsBoolean()
  rest_sync_enabled?: boolean;

  @IsOptional()
  @IsString()
  rest_api_token?: string;

  @IsOptional()
  @IsBoolean()
  clear_rest_api_token?: boolean;

  @IsOptional()
  @IsString()
  rest_api_username?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(1)
  flespi_default_device_type_id?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(1)
  flespi_channel_id?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(1)
  flespi_stream_id?: number | null;

  @IsOptional()
  @IsString()
  notes?: string | null;
}

