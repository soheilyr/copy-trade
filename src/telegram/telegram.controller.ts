import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { TelegramService } from './telegram.service';
import { StartLoginDto } from './dto/start-login.dto';
import { CompleteLoginDto } from './dto/complete-login.dto';
import {
  CompleteLoginResponseDto,
  StartLoginResponseDto,
  TelegramMeResponseDto,
} from './dto/telegram-login-response.dto';

@ApiTags('Telegram')
@Controller('telegram')
export class TelegramController {
  constructor(private readonly telegramService: TelegramService) {}

  @Post('login/start')
  @ApiOperation({
    summary: 'Start Telegram login',
    description:
      'Sends a login code to the provided Telegram phone number and returns phoneCodeHash.',
  })
  @ApiBody({
    type: StartLoginDto,
  })
  @ApiOkResponse({
    description: 'Login code sent successfully.',
    type: StartLoginResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Invalid phone number or validation error.',
  })
  @ApiInternalServerErrorResponse({
    description: 'Telegram API error or server error.',
  })
  startLogin(@Body() dto: StartLoginDto) {
    return this.telegramService.startLogin(dto);
  }

  @Post('login/complete')
  @ApiOperation({
    summary: 'Complete Telegram login',
    description:
      'Completes Telegram login using phone number, phone code, and phoneCodeHash. If 2FA is enabled, password is required.',
  })
  @ApiBody({
    type: CompleteLoginDto,
  })
  @ApiOkResponse({
    description: 'Telegram account logged in successfully.',
    type: CompleteLoginResponseDto,
  })
  @ApiBadRequestResponse({
    description:
      'Invalid phone code, missing required fields, or validation error.',
  })
  @ApiUnauthorizedResponse({
    description:
      'Two-step verification password is required or password is invalid.',
  })
  @ApiInternalServerErrorResponse({
    description: 'Telegram API error or server error.',
  })
  completeLogin(@Body() dto: CompleteLoginDto) {
    return this.telegramService.completeLogin(dto);
  }
  @Get('accounts')
  @ApiOperation({
    summary: 'Get Telegram account profiles',
    description: 'Return every telegram accounts info saved!',
  })
  @ApiOkResponse({
    description: 'Telegram accounts returned successfully.',
    type: TelegramMeResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Not any Telegram account not found in database.',
  })
  @ApiInternalServerErrorResponse({
    description: 'Telegram API error or server error.',
  })
  getAll() {
    return this.telegramService.getAll();
  }
  @Get('accounts/:id/me')
  @ApiOperation({
    summary: 'Get Telegram account profile',
    description:
      'Connects to Telegram using the saved sessionString and returns basic Telegram user information.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    example: 1,
    description: 'TelegramAccount database ID.',
  })
  @ApiOkResponse({
    description: 'Telegram account profile returned successfully.',
    type: TelegramMeResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Telegram account not found in database.',
  })
  @ApiUnauthorizedResponse({
    description: 'Telegram session is invalid or expired.',
  })
  @ApiInternalServerErrorResponse({
    description: 'Telegram API error or server error.',
  })
  getMe(@Param('id') id: string) {
    return this.telegramService.getMe(id);
  }
  @Get('listeners/status')
  getListenersStatus() {
    return this.telegramService.getAllListenerStatuses();
  }
  @Get('listeners/:telegramAccountId/health')
  checkHealth(@Param('telegramAccountId') telegramAccountId: string) {
    return this.telegramService.checkListenerHealth(telegramAccountId);
  }
  // @Get('accounts/:id/dialogs')
  // getDialogsForDebug(@Param('id', ParseIntPipe) id: string) {
  //   return this.telegramService.getDialogsForDebug(id);
  // }
  @Get('accounts/:id/channels')
  getAccountChannels(@Param('id') id: string) {
    return this.telegramService.getAccountChannels(id);
  }
  @Get('accounts/:id/channels/:channelId/messages')
  getAccountChannelMessages(
    @Param('id') id: string,
    @Param('channelId') channelId: string,
  ) {
    return this.telegramService.getChannelMessages(id, channelId);
  }
  @Post('accounts/:id/channels/:channelId/listen/start')
  startListen(@Param('id') id: string, @Param('channelId') channelId: string) {
    return this.telegramService.startSignalChannelListener(id, channelId);
  }
  @Post('accounts/:id/channels/listen/stop')
  stopListen(@Param('id') id: string) {
    return this.telegramService.stopSignalChannelListener(id);
  }
}
