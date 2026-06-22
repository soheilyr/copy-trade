import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StartLoginResponseDto {
  @ApiProperty({
    example: 'abcd1234_phone_code_hash',
    description:
      'Telegram phone code hash. Use this value in complete login endpoint.',
  })
  phoneCodeHash: string;

  @ApiProperty({
    example: 'Login code sent successfully',
  })
  message: string;
}

export class CompleteLoginResponseDto {
  @ApiProperty({
    example: 1,
    description: 'Internal database ID of the Telegram account.',
  })
  id: number;

  @ApiProperty({
    example: '+989123456789',
  })
  phoneNumber: string;

  @ApiProperty({
    example: 'ACTIVE',
    description: 'Telegram account status in database.',
  })
  status: string;

  @ApiProperty({
    example: 'Telegram account logged in successfully',
  })
  message: string;
}

export class TelegramMeResponseDto {
  @ApiProperty({
    example: '123456789',
    description: 'Telegram user ID.',
  })
  telegramUserId: string;

  @ApiPropertyOptional({
    example: 'my_username',
  })
  username?: string;

  @ApiPropertyOptional({
    example: 'Ali',
  })
  firstName?: string;

  @ApiPropertyOptional({
    example: 'Ahmadi',
  })
  lastName?: string;

  @ApiProperty({
    example: '+989123456789',
  })
  phoneNumber: string;
}
