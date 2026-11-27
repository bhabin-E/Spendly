import { Module } from '@nestjs/common';

import { PrismaModule } from '../database/prisma.module';
import { BanksController } from './banks.controller';

@Module({
  imports: [PrismaModule],
  controllers: [BanksController],
})
export class BanksModule {}
