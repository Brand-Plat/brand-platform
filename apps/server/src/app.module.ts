// Arm A's root module and app factory: NestJS on @nestjs/platform-fastify with the nestjs-zod pipe and serializer
// (ADR-0004, ADR-0005). Tests, the OpenAPI writer and main.ts all build the app here.
import 'reflect-metadata';
import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE, NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { type OrderDesk, randomTraceId } from '@repo/s001-sample';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';
import { OrdersController } from './orders.controller.js';
import { OrderPlacement, orderDeskProvider } from './orders.providers.js';
import { ProbeController } from './probe.controller.js';
import { ProblemFilter } from './problem.filter.js';
import { registerTraceId } from './trace-id.js';

@Module({})
class AppModule {
  static with(desk: OrderDesk): DynamicModule {
    return {
      module: AppModule,
      controllers: [OrdersController, ProbeController],
      providers: [
        orderDeskProvider(desk),
        OrderPlacement,
        { provide: APP_PIPE, useClass: ZodValidationPipe },
        { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
        { provide: APP_FILTER, useClass: ProblemFilter },
      ],
    };
  }
}

export interface AppOptions {
  desk: OrderDesk;
  // `stream` lets a test read the pino lines; production passes LOGGER_OPTIONS only (a type, no emitted code)
  logger: false | { level: string; stream?: { write(line: string): void } };
  generateTraceId?: () => string;
}

export type InjectableApp = NestFastifyApplication;

export async function createApp({ desk, logger, generateTraceId = randomTraceId }: AppOptions): Promise<InjectableApp> {
  // Nest's own logger keeps only warnings and errors; per-request logging is Fastify's pino logger, as in arm B
  const app = await NestFactory.create<NestFastifyApplication>(AppModule.with(desk), new FastifyAdapter({ logger }), {
    logger: ['error', 'warn'],
  });
  registerTraceId(app, generateTraceId);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}
