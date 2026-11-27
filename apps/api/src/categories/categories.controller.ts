import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';

import type { AuthPrincipal } from '../common/auth-principal';
import { CurrentUser } from '../common/current-user.decorator';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto, UpdateCategoryDto } from './categories.dto';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  list(@CurrentUser() user: AuthPrincipal) {
    return this.categories.list(user);
  }

  @Post()
  create(@CurrentUser() user: AuthPrincipal, @Body() input: CreateCategoryDto) {
    return this.categories.create(user, input);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateCategoryDto,
  ) {
    return this.categories.update(user, id, input);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.categories.remove(user, id);
  }
}
