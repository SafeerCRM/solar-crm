import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { LeadCategoryService } from './lead-category.service';

@Controller('lead-categories')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
export class LeadCategoryController {
  constructor(
    private readonly categoryService: LeadCategoryService,
  ) {}

  @Get()
  findAll() {
    return this.categoryService.findAll();
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.categoryService.findOne(id);
  }

  @Post()
  create(
    @Body() body: Record<string, any>,
  ) {
    return this.categoryService.create(body);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: Record<string, any>,
  ) {
    return this.categoryService.update(id, body);
  }
}
