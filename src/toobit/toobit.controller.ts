import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ToobitService } from './toobit.service';
import { PrismaService } from 'src/prisma/prisma.service';

@ApiTags('Toobit-exchange-data')
@Controller('toobit-data')
export class ToobitController {
  constructor(private readonly toobitService: ToobitService) {}
  @Get('/')
  @ApiOperation({
    summary: 'Get Toobit account profile',
    description:
      'Connects to Toobit using the .env access and secret key and returns basic Toobit user information.',
  })
  getAccountBalance() {
    return this.toobitService.getAccountSnapshot();
  }
}
