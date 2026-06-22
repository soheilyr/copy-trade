import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CompleteLoginDto {
  @ApiProperty({
    example: '+989123456789',
    description: 'Telegram phone number used in the start login step.',
  })
  @IsString()
  @IsNotEmpty()
  phoneNumber: string;

  @ApiProperty({
    example: '12345',
    description: 'Login code received from Telegram.',
  })
  @IsString()
  @IsNotEmpty()
  phoneCode: string;

  @ApiProperty({
    example: 'dcba1f23...',
    description:
      'phoneCodeHash returned from POST /telegram/login/start endpoint.',
  })
  @IsString()
  @IsNotEmpty()
  phoneCodeHash: string;

  @ApiPropertyOptional({
    example: 'my-telegram-2fa-password',
    description:
      'Telegram two-step verification password. Required only if 2FA is enabled.',
  })
  @IsString()
  @IsOptional()
  password?: string;
}
