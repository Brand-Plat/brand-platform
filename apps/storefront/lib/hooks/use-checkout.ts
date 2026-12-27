'use client';

import { ApiProblem, api, type Item, isProblem } from '@repo/api-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type BagItem, bagTotals, type Sums, watchBag } from '@/lib/client/bag';
import { choose, chosen, type Session, type Window } from '@/lib/client/checkout';
import { loginUrl } from '@/lib/client/login';
import { itemsOf, type Order, sumsOf } from '@/lib/client/orders';
import { markSignedIn, signedInHere } from '@/lib/client/session';
import { doneHref } from '@/lib/utils/paths';

const problemOf = (error: unknown) => (isProblem(error) ? error : new ApiProblem(0, {}));

/** Somebody whose session has run out signs in again and comes back here. */
export function signInAgain() {
  markSignedIn(false);
  window.location.replace(loginUrl());
}

/**
 * What a checkout step is about: the bag, or with ?order=<id> an order already
 * placed, looked back at. null until it is known. An empty bag goes back to the
 * bag, a signed-out visitor to sign-in, an unknown order to "Done!", which says so.
 */
export function useCheckout() {
  const [bag, setBag] = useState<{ items: BagItem[]; sums: Sums } | null>(null);
  const [placed, setPlaced] = useState<Order | null>(null);
  const placing = useRef(false);

  useEffect(() => {
    if (!signedInHere()) return void window.location.replace(loginUrl());
    const orderId = new URLSearchParams(window.location.search).get('order');
    if (orderId) {
      api('getMyOrder', { params: { orderId } }).then(setPlaced, (error) =>
        problemOf(error).status === 401 ? signInAgain() : window.location.replace(doneHref(orderId)),
      );
      return;
    }
    return watchBag((items) => {
      if (placing.current) return;
      if (items.length) setBag({ items, sums: bagTotals() });
      else window.location.replace('/cart/');
    });
  }, []);

  if (placed) return { items: itemsOf(placed), sums: sumsOf(placed), placed, placing };
  return bag && { ...bag, placed, placing };
}

type Address = Item<'listAddresses'>;
type Opened = { session: Session | null; problem: ApiProblem | null };

const firstPick = (items: Address[], prefer: string | undefined) =>
  [prefer, chosen().addressId].find((x) => items.some((a) => a.addressId === x)) ??
  (items.find((a) => a.isDefault) ?? items[0])?.addressId ??
  null;

const openFor = (addressId: string, wanted: Window | undefined) =>
  api('createCheckoutSession', { body: { addressId, ...(wanted && { deliveryWindow: wanted }) } });

function useOpening() {
  const [{ session, problem }, setOpened] = useState<Opened>({ session: null, problem: null });
  const [window, setWindow] = useState<Window | null>(null);
  const turn = useRef(0);

  const open = useCallback(async (id: string, wanted: Window | undefined) => {
    const mine = ++turn.current;
    try {
      const answer = await openFor(id, wanted);
      if (mine !== turn.current) return;
      setOpened({ session: answer, problem: null });
      setWindow(wanted ?? answer.delivery.earliestWindow);
    } catch (error) {
      const found = problemOf(error);
      if (mine !== turn.current) return;
      if (found.status === 401) return signInAgain();
      if (wanted && found.code === 'CHECKOUT_DELIVERY_UNAVAILABLE') {
        choose({ window: undefined });
        return open(id, undefined);
      }
      setOpened({ session: null, problem: found });
    }
  }, []);

  return { session, problem, window, setOpened, setWindow, open };
}

/**
 * The checkout itself, opened with the API for the chosen address and time: what
 * delivery costs, which times are free and which wallets can pay. Opened again
 * when either changes. addresses is null until they are known.
 */
export function useSession(active: boolean) {
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressId, setAddressId] = useState<string | null>(null);
  const { session, problem, window, setOpened, setWindow, open } = useOpening();

  const read = useCallback(
    async (prefer?: string) => {
      try {
        const { items } = await api('listAddresses');
        const id = firstPick(items, prefer);
        setAddresses(items);
        setAddressId(id);
        if (!id) return;
        choose({ addressId: id });
        await open(id, chosen().window);
      } catch (error) {
        const found = problemOf(error);
        if (found.status === 401) return signInAgain();
        setAddresses([]);
        setOpened({ session: null, problem: found });
      }
    },
    [open, setOpened],
  );

  useEffect(() => {
    if (active) void read();
  }, [active, read]);

  const pickAddress = (id: string) => {
    setAddressId(id);
    choose({ addressId: id });
    void open(id, window ?? undefined);
  };
  const pickWindow = (next: Window) => {
    setWindow(next);
    choose({ window: next });
    if (addressId) void open(addressId, next);
  };
  return {
    addresses,
    address: addresses?.find((a) => a.addressId === addressId) ?? null,
    session,
    problem,
    window,
    pickAddress,
    pickWindow,
    read,
  };
}
