import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module';
import { SmsEventsController } from './sms-events.controller';
import { SmsEventsService } from './sms-events.service';

@Module({
  imports: [PrismaModule],
  controllers: [SmsEventsController],
  providers: [SmsEventsService],
})
export class SmsEventsModule {}
