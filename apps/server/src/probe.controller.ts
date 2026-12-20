// Spike-only probes, hidden from the OpenAPI document: an Order the schema rejects (AC-11) and the created-order count
// the benchmark compares with the requests it sent (AC-17).
import { Controller, Get } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { INVALID_ORDER } from '@repo/s001-sample';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { z } from 'zod';
import { OrderDto } from './orders.controller.js';
// a value import: Nest resolves the constructor parameter from the design:paramtypes metadata of this class
import { OrderPlacement } from './orders.providers.js';

class StatsDto extends createZodDto(z.object({ ordersCreated: z.int() })) {}

@ApiExcludeController()
@Controller('api/spike-probes')
export class ProbeController {
  constructor(private readonly orders: OrderPlacement) {}

  @Get('invalid-order')
  @ZodResponse({ status: 200, type: OrderDto })
  invalidOrder() {
    return INVALID_ORDER;
  }

  @Get('stats')
  @ZodResponse({ status: 200, type: StatsDto })
  stats() {
    return { ordersCreated: this.orders.created };
  }
}
