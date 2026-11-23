# ADR-0015 — Wallets embebidas con Privy (reemplaza la parte de autenticación y custodia de ADR-0006)

- **Estado:** Aceptado. Describe lo que ya hace el código.
- **Fecha:** 2026-11-09
- **Reemplaza en parte a:** [ADR-0006](0006-custody-and-auth-model.md). Este ADR reemplaza la autenticación SEP-10 con Freighter y la frase "Fondealo nunca tiene claves". La regla de "sin wallet común de Fondealo" sigue vigente.

## Contexto

ADR-0006 decidió que cada usuario trajera su propia wallet (Freighter u otra vía Stellar Wallets Kit) y se autenticara con SEP-10. El producto tomó otro camino para que sea fácil de usar: una startup, una MYPE o un inversionista entra con su correo, sin instalar nada ni guardar frases semilla.

El código actual:

- `apps/web/src/hooks/use-stellar-wallet.ts` crea una wallet Stellar embebida con `useCreateWallet({ chainType: 'stellar' })` de `@privy-io/react-auth/extended-chains` la primera vez que el usuario entra. Stellar es una cadena "Tier 2" en Privy: la wallet no se crea sola y solo admite firma de bajo nivel.
- `apps/web/src/lib/auth/session.ts` verifica el access token de Privy guardado en una cookie httpOnly propia. De ahí saca el usuario y la dirección Stellar, y el rol se lee de `UserWallet`.
- En la base de datos de Fondealo se guarda la dirección pública y el rol. No se guardan claves privadas, frases semilla ni partes de una clave.
- No se usan firmantes de sesión, acciones delegadas ni wallets de servidor de Privy. Fondealo no puede firmar en nombre del usuario.

## Decisión

1. **La wallet de cada usuario es una wallet embebida de Privy**, creada al iniciar sesión. Es la única wallet que soporta la app.
2. **Fondealo no guarda claves privadas.** La gestión de la clave la hace Privy como proveedor contratado por Fondealo. Según la documentación de Privy, la clave solo se usa cuando el usuario autenticado autoriza una operación. Esto se debe volver a confirmar con la documentación y el contrato vigentes de Privy antes de usar dinero real.
3. **Prohibido sin un ADR nuevo:**
   - activar firmantes de sesión, acciones delegadas o wallets de servidor;
   - exportar o recuperar claves en nombre del usuario;
   - mover fondos desde una wallet de Fondealo.

   Cualquiera de esas piezas permitiría a Fondealo mover fondos de un usuario. Eso es custodia y podría convertirlo en proveedor de servicios de activos virtuales (PSAV: DS 006-2023-JUS; Res. SBS 02648-2024).
4. **Cómo se describe al usuario:** se dice que Fondealo crea su wallet con Privy al iniciar sesión, que Fondealo no guarda sus claves privadas en sus servidores y que cada operación la autoriza el propio usuario. **No** se dice "tú tienes tus claves" ni "nadie más puede acceder", porque eso depende del proveedor.

## Consecuencias

- (+) Entrar es fácil: correo o redes sociales, sin extensiones ni frases semilla.
- (+) Fondealo no tiene una base de claves que proteger.
- (−) Dependencia de Privy, que pasa a ser un proveedor crítico:
  - si Privy falla, el usuario no puede firmar;
  - Privy procesa datos personales (correo, dirección), así que debe aparecer en la política de privacidad como encargado de tratamiento. Hoy no aparece y queda pendiente para la revisión legal.
- (−) El usuario confía en Privy además de en Fondealo. Se debe explicar cómo exportar la wallet, si Privy lo permite para Stellar.
- (−) Para recibir aportes reales en un SPV hará falta un ADR de flujo de fondos, que defina:
  - quién recibe el dinero (una cuenta del SPV administrada por una entidad autorizada, no una wallet de Fondealo);
  - cómo se concilia;
  - qué registros exige la SBS o la SMV.

## Preguntas abiertas

- ¿Privy permite exportar la clave de una wallet Stellar Tier 2? Si no, ¿cuál es el plan de salida si se cambia de proveedor?
- ¿Qué dice el contrato con Privy sobre la disponibilidad, la ubicación de los datos y la notificación de incidentes?
- ¿Se activará la recuperación con un segundo factor (passkey) antes de manejar saldos reales?
