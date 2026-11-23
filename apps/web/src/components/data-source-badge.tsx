'use client';
import { Badge } from '@fondealo/ui';
import { useAppTranslation } from './app-locale-provider';
import type { DataSource } from '@/lib/data/opportunities';

const LABEL: Record<DataSource, string> = {
  chain: 'En vivo — Testnet',
  indexed: 'Eventos confirmados — Testnet',
  database: 'Datos de prueba guardados',
  demo: 'Datos de demostración',
  unavailable: 'Datos no disponibles',
};

const VARIANT: Record<DataSource, 'brand' | 'gold' | 'neutral'> = {
  chain: 'brand',
  indexed: 'brand',
  database: 'gold',
  demo: 'neutral',
  unavailable: 'neutral',
};

/** Tells the viewer exactly which tier answered — never claims to be live when it isn't. */
export function DataSourceBadge({ source }: { source: DataSource }) {
  const t = useAppTranslation();
  return <Badge variant={VARIANT[source]}>{t(LABEL[source])}</Badge>;
}
