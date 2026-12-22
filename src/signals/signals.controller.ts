import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SignalsService } from './signals.service';

@ApiTags('Signals')
@Controller('signals')
export class SignalsController {
  constructor(private readonly signals: SignalsService) {}

  @Get(':id')
  getSignal(@Param('id', ParseIntPipe) id: number) {
    return this.signals.getSignal(id);
  }
  @Get('/')
  getSignals() {
    return this.signals.getsignals();
  }
}
