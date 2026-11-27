import { Module } from '@nestjs/common';

import { PrismaModule } from '../database/prisma.module';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';
import { TransfersController } from './transfers.controller';

@Module({
  imports: [PrismaModule],
  controllers: [TransactionsController, TransfersController],
  providers: [TransactionsService],
})
export class TransactionsModule {}
