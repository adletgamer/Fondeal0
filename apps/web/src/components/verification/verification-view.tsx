import type { ReactNode } from 'react';
import { Badge, Card, Container } from '@fondealo/ui';
import { PassportStatus, type CredentialState } from '@fondealo/types';
import { formatDateLima } from '@/lib/format';
import { explorerBase, type PassportVerification } from '@/lib/data/passport-verification';

const CREDENTIAL_LABEL: Record<
  CredentialState,
  { text: string; variant: 'brand' | 'neutral' | 'danger' | 'info' }
> = {
  valid: { text: 'Vigente', variant: 'brand' },
  expired: { text: 'Vencida', variant: 'danger' },
  revoked: { text: 'Revocada', variant: 'danger' },
  suspended: { text: 'Suspendida', variant: 'danger' },
  missing: { text: 'Sin credencial', variant: 'neutral' },
};

const PASSPORT_LABEL: Record<PassportStatus, string> = {
  [PassportStatus.Active]: 'Activo',
  [PassportStatus.Frozen]: 'Congelado',
  [PassportStatus.Revoked]: 'Revocado',
};

const networkName = (network: string) => (network === 'public' ? 'Stellar' : 'Stellar Testnet');
const date = (seconds: number) => formatDateLima(seconds * 1000, 'long');

/** Public, chain-only verification result. Spanish only, like the other public tools. */
export function VerificationView({
  address,
  result,
}: {
  address: string;
  result: PassportVerification;
}) {
  return (
    <main id="main" className="min-h-screen bg-surface-0 pb-20">
      <Container className="max-w-3xl py-10">
        <p className="text-sm font-medium text-brand-text">Verificación pública</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink [text-wrap:balance]">
          Pasaporte Empresarial
        </h1>
        <p className="mt-2 max-w-2xl text-base text-ink-muted [text-wrap:pretty]">
          Esta página lee el contrato del Pasaporte directamente en la red. No consulta la base de
          datos de Fondealo ni necesita una cuenta.
        </p>
        <p className="mt-4 break-all font-mono text-sm text-ink">{address}</p>

        <div className="mt-8 space-y-6">
          <Result result={result} address={address} />
        </div>

        <VerifyAnother />
      </Container>
    </main>
  );
}

function Result({ result, address }: { result: PassportVerification; address: string }) {
  switch (result.status) {
    case 'invalid-address':
      return (
        <Notice title="Esa no es una cuenta de Stellar válida">
          Una cuenta empieza con G y tiene 56 caracteres. Revisa que la hayas copiado completa.
        </Notice>
      );
    case 'not-configured':
      return (
        <Notice title="La verificación no está disponible en este entorno">
          Falta configurar el contrato del Pasaporte.
        </Notice>
      );
    case 'unavailable':
      return (
        <Notice title="No pudimos leer el contrato ahora">
          La red no respondió. Vuelve a intentarlo en unos minutos. No mostramos datos guardados en
          su lugar.
        </Notice>
      );
    case 'no-passport':
      return (
        <>
          <Notice title="Esta cuenta no tiene un Pasaporte">
            El contrato no tiene un Pasaporte emitido para esta cuenta en{' '}
            {networkName(result.network)}.
          </Notice>
          <Proof contractId={result.contractId} network={result.network} address={address} />
        </>
      );
    case 'found': {
      const { passport, credential, credentialState, network } = result;
      const label = CREDENTIAL_LABEL[credentialState];
      const status = passport.status ?? PassportStatus.Active;
      return (
        <>
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-medium text-ink">Credencial KYB</h2>
              <Badge variant={label.variant} dot="static">
                {label.text}
              </Badge>
            </div>
            <p className="mt-2 text-sm text-ink-muted [text-wrap:pretty]">
              {credentialState === 'valid'
                ? 'El emisor de Fondealo firmó esta credencial en la red. Por política, solo la firma después de revisar la identidad de la empresa.'
                : credentialState === 'missing'
                  ? 'El Pasaporte existe, pero todavía no tiene una credencial KYB en la red.'
                  : credentialState === 'suspended'
                    ? 'La credencial no vale mientras el Pasaporte no esté activo.'
                    : 'Esta credencial ya no vale. Pide a la empresa una verificación actualizada.'}
            </p>
            {credential && (
              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label="Emitida">{date(credential.issuedAt)}</Field>
                <Field label="Vence">{date(credential.expiresAt)}</Field>
                <Field label="Emisor" mono>
                  {credential.issuer}
                </Field>
                <Field label="Compromiso de la evidencia" mono>
                  {credential.dataHash}
                </Field>
              </dl>
            )}
          </Card>

          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-medium text-ink">
                Pasaporte{passport.passportId !== undefined ? ` n.º ${passport.passportId}` : ''}
              </h2>
              <Badge variant={status === PassportStatus.Active ? 'brand' : 'danger'}>
                {PASSPORT_LABEL[status]}
              </Badge>
            </div>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Emitido">{date(passport.issuedAt)}</Field>
              <Field label="Última actualización">{date(passport.updatedAt)}</Field>
              <Field label="Puntaje de pagos">
                {passport.score} / 1000 · banda {passport.riskBand}
              </Field>
              <Field label="Préstamos pagados">
                {passport.loansRepaid} de {passport.loansTotal}
              </Field>
            </dl>
            <p className="mt-4 text-xs text-ink-faint">
              El puntaje solo refleja pagos de préstamos registrados en el contrato.
            </p>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-medium text-ink">Qué significa y qué no</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-ink-muted">
              <li>
                Una credencial vigente no es una aprobación de crédito ni una recomendación de
                inversión.
              </li>
              <li>
                Los documentos de la empresa no están en la red. El compromiso permite comprobarlos
                si la empresa te los comparte.
              </li>
              {network !== 'public' && (
                <li>Stellar Testnet es una red de pruebas: aquí no se mueve dinero real.</li>
              )}
            </ul>
            <p className="mt-4 text-xs text-ink-faint">
              Leído de la red el {formatDateLima(result.checkedAt * 1000, 'long')}.
            </p>
          </Card>

          <Proof contractId={result.contractId} network={network} address={address} />
        </>
      );
    }
  }
}

function Proof({
  contractId,
  network,
  address,
}: {
  contractId: string;
  network: string;
  address: string;
}) {
  const base = explorerBase(network);
  return (
    <Card className="p-6">
      <h2 className="text-lg font-medium text-ink">Compruébalo tú mismo</h2>
      <p className="mt-2 text-sm text-ink-muted">
        Cualquier persona puede llamar a <code className="font-mono">is_credential_valid</code> en
        este contrato de {networkName(network)}.
      </p>
      <dl className="mt-4 grid gap-4">
        <Field label="Contrato del Pasaporte" mono>
          {contractId}
        </Field>
      </dl>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <a
          className="font-medium text-brand-text underline underline-offset-4"
          href={`${base}/contract/${contractId}`}
          target="_blank"
          rel="noreferrer"
        >
          Ver el contrato en Stellar Expert
        </a>
        <a
          className="font-medium text-brand-text underline underline-offset-4"
          href={`${base}/account/${address}`}
          target="_blank"
          rel="noreferrer"
        >
          Ver la cuenta
        </a>
      </div>
    </Card>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="p-6" role="status">
      <h2 className="text-lg font-medium text-ink">{title}</h2>
      <p className="mt-2 text-sm text-ink-muted">{children}</p>
    </Card>
  );
}

function Field({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-faint">{label}</dt>
      <dd className={`mt-1 text-sm text-ink ${mono ? 'break-all font-mono' : ''}`}>{children}</dd>
    </div>
  );
}

/** Plain GET form: works without JavaScript. */
export function VerifyAnother({ defaultValue = '' }: { defaultValue?: string }) {
  return (
    <form action="/verificar" method="get" className="mt-10">
      <label htmlFor="cuenta" className="block text-sm font-medium text-ink">
        Verificar otra cuenta
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="cuenta"
          name="cuenta"
          required
          defaultValue={defaultValue}
          autoComplete="off"
          spellCheck={false}
          placeholder="G…"
          className="min-h-11 w-full rounded-xl border border-line bg-surface-100 px-3 font-mono text-sm text-ink placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        />
        <button
          type="submit"
          className="min-h-11 rounded-xl bg-brand-fill px-5 text-sm font-medium text-on-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          Verificar
        </button>
      </div>
    </form>
  );
}
