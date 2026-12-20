// The sample module's routes in arm A: nestjs-zod validates the body and serializes the response through the shared
// Zod schemas.
import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { CreateOrderRequest, Order, Problem, requireIdempotencyKey, ValidationProblem } from '@repo/s001-sample';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { z } from 'zod';
// a value import: Nest resolves the constructor parameter from the design:paramtypes metadata of this class
import { OrderPlacement } from './orders.providers.js';

export class CreateOrderDto extends createZodDto(CreateOrderRequest) {}
export class OrderDto extends createZodDto(Order) {}
export class ProblemDto extends createZodDto(Problem) {}
export class ValidationProblemDto extends createZodDto(ValidationProblem) {}
class HealthDto extends createZodDto(z.object({ status: z.literal('ok') })) {}

const problem = (status: number, description: string, dto: typeof ProblemDto | typeof ValidationProblemDto) =>
  ApiResponse({
    status,
    description,
    content: { 'application/problem+json': { schema: { $ref: getSchemaPath(dto.Output) } } },
  });

@Controller('api')
@ApiExtraModels(ProblemDto.Output, ValidationProblemDto.Output)
export class OrdersController {
  constructor(private readonly orders: OrderPlacement) {}

  @Post('orders')
  @ZodResponse({ status: 201, description: 'The created order', type: OrderDto })
  @problem(400, 'Idempotency-Key missing', ProblemDto)
  @problem(404, 'Offer not found', ProblemDto)
  @problem(409, 'Idempotency key reused, or the price changed', ProblemDto)
  @problem(422, 'Validation failed', ValidationProblemDto)
  @problem(500, 'Internal error', ProblemDto)
  create(@Body() body: CreateOrderDto, @Headers('idempotency-key') key: unknown) {
    return this.orders.place(requireIdempotencyKey(key), body);
  }

  @Get('health')
  @ZodResponse({ status: 200, description: 'The process is up', type: HealthDto })
  health() {
    return { status: 'ok' as const };
  }
}
