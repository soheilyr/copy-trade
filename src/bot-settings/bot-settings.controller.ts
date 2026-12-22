import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { BotSettingsService } from './bot-settings.service';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PrismaService } from 'src/prisma/prisma.service';
import { addBotSettingDto, editBotSettingDto } from './dtio/addBotSettingDto';
@ApiTags('BotSettings')
@Controller('bot-settings')
export class BotSettingsController {
  constructor(
    private readonly botService: BotSettingsService,
    private readonly prisma: PrismaService,
  ) {}
  @Get('/')
  getBotSettings() {
    return this.botService.getBotSettingData();
  }
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create bot settings',
    description: 'Creates trading settings for a user.',
  })
  @ApiBody({ type: addBotSettingDto })
  @ApiResponse({
    status: 201,
    description: 'Bot settings created successfully.',
  })
  @ApiResponse({
    status: 404,
    description: 'User not found.',
  })
  @ApiResponse({
    status: 409,
    description: 'Bot settings already exist for this user.',
  })
  async create(@Body() dto: addBotSettingDto) {
    return {
      message: 'Bot settings created successfully',
      data: await this.botService.addBotSetting(dto),
    };
  }

  @Patch(':userId')
  editBotSetting(
    @Param('userId') userId: string,
    @Body() dto: editBotSettingDto,
  ) {
    return this.botService.editBotSetting(userId, dto);
  }
}
