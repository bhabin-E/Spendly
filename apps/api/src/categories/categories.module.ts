import { Module } from '@nestjs/common';

import { PrismaModule } from '../database/prisma.module';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { RulesController } from './rules.controller';
import { RulesService } from './rules.service';

@Module({
  imports: [PrismaModule],
  controllers: [CategoriesController, RulesController],
  providers: [CategoriesService, RulesService],
})
export class CategoriesModule {}
