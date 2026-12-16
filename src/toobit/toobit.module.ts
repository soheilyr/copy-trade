import { Module } from '@nestjs/common';
import { ToobitService } from './toobit.service';
import { ToobitController } from './toobit.controller';

@Module({
  providers: [ToobitService],
  exports: [ToobitService],
  controllers: [ToobitController],
})
export class ToobitModule {}
