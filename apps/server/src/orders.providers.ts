// Arm A's providers (ADR-0004): the framework-free order desk is wired through a useFactory provider, and
// OrderPlacement is injected by its class type, which only works when tsc emits design:paramtypes.
import { Inject, Injectable } from '@nestjs/common';
import { type CreateOrderRequest, type Order, type OrderDesk, problemFromOutcome } from '@repo/s001-sample';

export const ORDER_DESK = Symbol('ORDER_DESK');

export const orderDeskProvider = (desk: OrderDesk) => ({ provide: ORDER_DESK, useFactory: () => desk });

@Injectable()
export class OrderPlacement {
  constructor(@Inject(ORDER_DESK) private readonly desk: OrderDesk) {}

  /** The created or replayed order, or the problem the outcome maps to. */
  place(key: string, request: CreateOrderRequest): Order {
    const outcome = this.desk.place(key, request);
    if (outcome.kind === 'created' || outcome.kind === 'replayed') return outcome.order;
    throw problemFromOutcome(outcome);
  }

  get created(): number {
    return this.desk.created;
  }
}
