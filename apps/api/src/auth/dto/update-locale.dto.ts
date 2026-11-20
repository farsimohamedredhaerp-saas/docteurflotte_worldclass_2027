import { IsIn, IsNotEmpty, IsString } from 'class-validator';

export class UpdateLocaleDto {
  @IsString()
  @IsNotEmpty()
  @IsIn(['fr', 'ar', 'en'], { message: 'La langue doit être fr, ar ou en.' })
  locale!: string;
}

