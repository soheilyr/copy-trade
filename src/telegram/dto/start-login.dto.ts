import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsPhoneNumber, IsString } from 'class-validator';

export class StartLoginDto {
  @ApiProperty({
    example: '+989123456789',
    description:
      'Telegram phone number in international format. Example: +989123456789',
  })
  @IsString()
  @IsNotEmpty()
  phoneNumber: string;
}
