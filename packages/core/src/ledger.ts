import { db, ledgerEntries, ledgerTransactions, LEDGER_ACCOUNTS } from "@medical/database";
import { fromPaise, type Paise } from "./money";

type Account = (typeof LEDGER_ACCOUNTS)[number];
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface LedgerLine {
  account: Account;
  debit?: Paise;
  credit?: Paise;
  partyType?: string;
  partyId?: number;
  memo?: string;
}

/**
 * Posts a balanced, idempotent double-entry transaction. Re-posting the same txnId is a no-op,
 * so retries of webhooks, deliveries or settlements never double count money.
 */
export async function postLedger(tx: Tx | typeof db, txnId: string, kind: string, refType: string, refId: number, lines: LedgerLine[]): Promise<boolean> {
  const clean = lines.filter((l) => (l.debit ?? 0) !== 0 || (l.credit ?? 0) !== 0);
  const dr = clean.reduce((s, l) => s + (l.debit ?? 0), 0);
  const cr = clean.reduce((s, l) => s + (l.credit ?? 0), 0);
  if (dr !== cr) throw new Error(`Unbalanced ledger transaction ${txnId}: debit ${dr} != credit ${cr}`);
  try {
    await tx.insert(ledgerTransactions).values({ txnId, kind });
  } catch (e) {
    if ((e as { code?: string; cause?: { code?: string } }).code === "ER_DUP_ENTRY" || (e as { cause?: { code?: string } }).cause?.code === "ER_DUP_ENTRY") return false;
    throw e;
  }
  if (clean.length)
    await tx.insert(ledgerEntries).values(
      clean.map((l) => ({
        txnId,
        account: l.account,
        partyType: l.partyType ?? null,
        partyId: l.partyId ?? null,
        refType,
        refId,
        debit: fromPaise(l.debit ?? 0),
        credit: fromPaise(l.credit ?? 0),
        memo: l.memo ?? null,
      })),
    );
  return true;
}
