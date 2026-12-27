# Cabeceras de seguridad de la web pública

Estado: **CSP completa en modo Report-Only** desde el PR que agrega este documento. Este archivo explica qué se envía, por qué, y cómo pasar a modo estricto (enforce).

## Qué se envía

Todo sale de `apps/web/src/lib/security-headers.mjs`.

| Cabecera | Valor | Modo |
| --- | --- | --- |
| `Content-Security-Policy` | `frame-ancestors 'none'; object-src 'none'; base-uri 'self'` | Estricto |
| `Content-Security-Policy-Report-Only` | La política completa (ver abajo) | Solo reporta |
| `X-Frame-Options` | `DENY` | Estricto |
| `X-Content-Type-Options` | `nosniff` | Estricto |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Estricto |
| `Permissions-Policy` | Cámara, micrófono, geolocalización, pagos, USB y topics desactivados | Estricto |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` | Estricto |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` | Estricto |
| `Reporting-Endpoints` | `csp="/api/csp-report"` | — |

Lo que ya es estricto no depende de ningún flujo de inicio de sesión: nadie puede meter la web en un iframe (clickjacking), no hay plugins y no se puede secuestrar `<base>`.

## La política completa

Hay dos variantes, porque un nonce solo funciona en páginas que se renderizan por petición.

| Rutas | Quién pone la cabecera | `script-src` |
| --- | --- | --- |
| `/onboarding`, `/business/*`, `/invest/*` | `src/middleware.ts` | Nonce por petición, `'strict-dynamic'` y el hash del script de tema. Sin `'unsafe-inline'`. |
| Todo lo demás (landing, legales, API) | `next.config.mjs` | `'self' 'unsafe-inline'`, porque son páginas prerenderizadas y los datos de hidratación de Next van en línea. Sin `eval`. |

Orígenes externos permitidos, y nada más:

- **Privy** (según su guía oficial de CSP): `auth.privy.io`, `*.rpc.privy.systems`, WalletConnect (`relay`, `verify`, `explorer-api`), `www.walletlink.org` y Cloudflare Turnstile (`challenges.cloudflare.com`).
- **Stellar**: `friendbot.stellar.org`, la única llamada que hace el navegador (fondos de prueba en Testnet).
- **Vercel**: `vercel.live` y sus recursos, **solo en despliegues Preview** (la barra de comentarios). Producción no los permite.
- **Didit**: no necesita entrada. La verificación de identidad es una navegación completa a la página alojada de Didit, y la CSP no gobierna navegaciones. Si algún día se incrusta en un iframe, hará falta `frame-src` y permitir la cámara para ese origen en `Permissions-Policy`.
- **Fuentes**: solo `'self'`; ya no se usa Google Fonts.

## Reportes

El navegador envía las violaciones a `POST /api/csp-report`. El endpoint guarda solo la directiva, el origen y la ruta bloqueados y la página (sin query string, sin muestras de script, sin IP) y lo escribe en los logs de Vercel con el prefijo `[csp-report]`.

Para verlos: logs del proyecto `fondealo` en Vercel, filtro `csp-report`.

Ruido esperado: las extensiones del navegador inyectan scripts y generan reportes que no son nuestros (`chrome-extension:`, `moz-extension:`).

## Plan para pasar a modo estricto

1. **Observar (1 a 2 semanas en producción).** Revisar los reportes con tráfico real. Probar a mano: inicio de sesión por correo, inicio con wallet (WalletConnect y Coinbase), creación de la wallet embebida, fondos de prueba, cierre de sesión.
2. **Corregir.** Cada origen que falte se agrega en `security-headers.mjs` con un comentario que diga para qué sirve. Si un reporte no corresponde a una función nuestra, no se agrega.
3. **Rutas con sesión primero.** Mover la política con nonce de `Content-Security-Policy-Report-Only` a `Content-Security-Policy` solo en el middleware. Son las rutas donde un XSS haría más daño y las que ya tienen la política fuerte. Ojo: la CSP pertenece al documento, así que quien llega a `/onboarding` navegando desde la landing (sin recarga) conserva la política de la landing; la política con nonce solo aplica en cargas completas de esas rutas.
4. **Páginas públicas después.** Hoy necesitan `'unsafe-inline'` porque `PrivyProviders` envuelve el layout raíz y las páginas son estáticas. Cuando Privy se cargue solo en las rutas con sesión (hallazgo P2-9 de la auditoría), se puede pasar a estricto con una política sin terceros.
5. **Después de cada actualización del SDK de Privy**, repetir la prueba manual del paso 1 antes de publicar.

Cómo revertir: borrar la cabecera estricta del middleware y volver a dejarla en Report-Only. No hay estado que migrar.

## Límites conocidos

- Mientras carga la fuente, el texto usa Arial sin ajuste de ancho (`size-adjust: 100%`) en Onest, Unbounded y Sora. El resultado final es idéntico, pero puede haber un poco más de salto de diseño que con `next/font/google` en conexiones lentas. Se corrige escribiendo a mano las caras de respaldo con sus métricas.
- `next.config.mjs` pone la política Report-Only solo fuera de las rutas del middleware, para que la cabecera tenga una sola fuente. `/design-system` usa la política estática.
- El endpoint de reportes guarda la ruta de la página; un identificador dentro de la ruta quedaría en el log. Si la fase Report-Only se alarga, conviene un límite de frecuencia en el firewall de Vercel para `/api/csp-report`.
- `style-src` mantiene `'unsafe-inline'`: Next, Tailwind y el modal de Privy escriben estilos en línea.
- Las páginas públicas permiten scripts en línea hasta completar el paso 4.
- Next lee el nonce de la cabecera `Content-Security-Policy` de la **petición**. Por eso el middleware reenvía la política con nonce bajo ese nombre y deja que `next.config.mjs` ponga la política estricta de la respuesta. Hay una prueba que lo protege (`src/middleware.test.ts`).
- El endpoint de reportes no tiene autenticación (los navegadores no la envían). Está acotado por tamaño y por campos, pero alguien podría llenar los logs con reportes falsos.
- No se pide `preload` en HSTS: es difícil de revertir y es una decisión del dueño del dominio.
