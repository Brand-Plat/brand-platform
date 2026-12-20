import { reserve } from "../../inventory";
import { vatOn } from "@repo/domain-et/src/vat";
export const place = (n: number): bigint => vatOn(BigInt(reserve(n)));
