'use client';
import { Card } from '@fondealo/ui';
import type { ChainTransactionView } from '@/lib/data/opportunities';
import { useAppTranslation } from './app-locale-provider';

export function ChainTransactionHistory({
  transactions,
}: {
  transactions: ChainTransactionView[] | null;
}) {
  const t = useAppTranslation();
  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold text-slate-900">
        {t('Recent Stellar transactions (up to 50)')}
      </h2>
      {transactions === null ? (
        <p className="mt-3 text-sm text-amber-700">
          {t('Transaction history is temporarily unavailable while reconciliation is pending.')}
        </p>
      ) : transactions.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">
          {t('No confirmed escrow transactions are indexed for this opportunity.')}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {transactions.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <div>
                <div className="font-medium capitalize text-slate-800">{t(item.kind)}</div>
                <div className="text-xs text-slate-500">
                  {t('Ledger')} {item.ledger}
                </div>
              </div>
              <div className="text-right">
                <div className="font-medium text-slate-700">
                  {item.amount === null ? '—' : `${item.amount} USDC`}
                </div>
                <code className="text-xs text-slate-500" title={item.txHash}>
                  {item.txHash.slice(0, 10)}…{item.txHash.slice(-8)}
                </code>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
