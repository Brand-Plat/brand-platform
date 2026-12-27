import { useCallback, useRef } from 'react';

type Ask = () => void;
type Question = { press: number; ask: Ask | null };

/**
 * Items pressed one after another are looked up side by side, and some then
 * need an answer from the customer. Only the last of those asks, once every
 * item pressed after it is known to need none. `lookedUp` says whether that
 * made one of them ask. It forgets the press, so ask `isLastPress` first.
 */
export function useLastQuestion() {
  const presses = useRef(0);
  const looking = useRef(new Map<string, number>());
  const last = useRef<Question>({ press: 0, ask: null });

  const pressed = useCallback((key: string) => {
    presses.current += 1;
    looking.current.set(key, presses.current);
  }, []);
  const lookedUp = useCallback((key: string, ask: Ask | null) => {
    const press = looking.current.get(key) ?? 0;
    looking.current.delete(key);
    if (ask && press > last.current.press) last.current = { press, ask };
    const question = last.current;
    if (!question.ask || [...looking.current.values()].some((other) => other > question.press)) return false;
    last.current = { press: question.press, ask: null };
    question.ask();
    return true;
  }, []);
  const isLooking = useCallback((key: string) => looking.current.has(key), []);
  const isLastPress = useCallback((key: string) => looking.current.get(key) === presses.current, []);
  return { pressed, lookedUp, isLooking, isLastPress };
}
