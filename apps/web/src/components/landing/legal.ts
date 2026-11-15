import type { Locale } from './content';

/**
 * Legal pages linked from the landing footer. They describe only what the
 * site does today (see lib/actions/waitlist.ts and the WaitlistEntry model):
 * pending review by counsel before the platform opens.
 */
export type LegalKind = 'privacy' | 'legal';

export interface LegalDoc {
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; body: string[] }[];
}

export const LEGAL_PATHS: Record<Locale, Record<LegalKind, string>> = {
  es: { privacy: '/privacidad', legal: '/aviso-legal' },
  en: { privacy: '/en/privacy', legal: '/en/legal' },
};

export const legal: Record<Locale, Record<LegalKind, LegalDoc> & { back: string }> = {
  es: {
    back: 'Volver al inicio',
    privacy: {
      title: 'Privacidad',
      updated: 'Última actualización: 15 de noviembre de 2026',
      intro:
        'Esta página explica qué datos recoge este sitio y la lista de acceso anticipado de Fondealo, para qué los usamos y cómo puedes pedir que los borremos.',
      sections: [
        {
          heading: 'Qué datos recogemos',
          body: [
            'Cuando te unes a la lista guardamos tu nombre, tu correo, tu perfil y el país de constitución de tu empresa. Si lo indicas, también el nombre de tu empresa.',
            'Si te registras desde el diagnóstico empresarial, también guardamos tus respuestas (seis opciones de una escala fija, sin texto libre ni documentos), tu segmento, la etapa de tu startup si corresponde y el resultado orientativo. Si haces el diagnóstico y no te registras, tus respuestas se quedan en tu navegador y no las guardamos.',
            'Si llegaste desde una campaña, guardamos sus etiquetas (por ejemplo, la red social o el nombre de la campaña) y la página por la que entraste, para saber qué canales funcionan.',
            'Guardamos la versión del consentimiento que aceptaste y la fecha. Para limitar registros abusivos podemos guardar un valor cifrado derivado de tu dirección IP, nunca la dirección en sí.',
          ],
        },
        {
          heading: 'Para qué los usamos',
          body: [
            'Para confirmar tu registro con un correo de bienvenida, enviarte novedades sobre Business Passport y el desarrollo de Fondealo, y entender mejor qué necesitan las empresas que se registran.',
            'El resultado del diagnóstico es una autoevaluación. No lo usamos para verificar tu empresa, evaluar tu crédito ni decidir sobre financiamiento.',
            'No vendemos tus datos ni los usamos para publicidad de terceros.',
          ],
        },
        {
          heading: 'Con quién se comparten',
          body: [
            'Solo con los proveedores que operan la lista por encargo nuestro: Vercel (alojamiento del sitio), Neon (base de datos) y Resend (envío de correos). Sus servidores están en Estados Unidos, por lo que tus datos se transfieren a ese país.',
            'No vendemos tus datos ni los compartimos con inversionistas, financiadores u otras empresas.',
            'Tus datos personales y tributarios no se registran en blockchain.',
          ],
        },
        {
          heading: 'Cuánto tiempo los conservamos',
          body: [
            'Mientras dure el acceso anticipado o hasta que pidas borrarlos, lo que ocurra primero.',
          ],
        },
        {
          heading: 'Tus derechos',
          body: [
            'Puedes pedir una copia o una corrección, que borremos tus datos, oponerte a su uso o retirar tu consentimiento cuando quieras. Para hacerlo, responde a cualquiera de nuestros correos.',
            'Si consideras que no atendimos tu pedido, puedes presentar un reclamo ante la Autoridad Nacional de Protección de Datos Personales del Ministerio de Justicia y Derechos Humanos.',
          ],
        },
        {
          heading: 'Alcance',
          body: [
            'Esta versión cubre el sitio público y la lista de acceso anticipado. Antes de abrir el acceso general a la plataforma publicaremos una política completa.',
          ],
        },
      ],
    },
    legal: {
      title: 'Aviso legal',
      updated: 'Última actualización: 15 de noviembre de 2026',
      intro:
        'Fondealo es una plataforma en acceso anticipado para que startups y empresas construyan su Business Passport.',
      sections: [
        {
          heading: 'Lo que Fondealo no es',
          body: [
            'Fondealo no es una entidad financiera. No presta, no invierte ni intermedia inversiones.',
            'No emite, estructura ni coloca valores o tokens, y no ofrece asesoría de inversión.',
            'Contar con un Business Passport no asegura financiamiento, inversionistas ni el cierre de una ronda.',
          ],
        },
        {
          heading: 'Contenido ilustrativo',
          body: [
            'Las vistas del producto en este sitio son ilustrativas. No corresponden a empresas reales ni a verificaciones realizadas.',
          ],
        },
        {
          heading: 'Tecnología',
          body: [
            'Los componentes construidos sobre Stellar están en etapa piloto y no se usan en producción.',
          ],
        },
      ],
    },
  },
  en: {
    back: 'Back to home',
    privacy: {
      title: 'Privacy',
      updated: 'Last updated: 15 November 2026',
      intro:
        'This page explains what data this site and the Fondealo early-access list collect, what we use it for and how you can ask us to delete it.',
      sections: [
        {
          heading: 'What we collect',
          body: [
            'When you join the list we store your name, your email, your profile and your company’s country of incorporation. If you provide it, also your company’s name.',
            'If you register from the business diagnostic, we also store your answers (six options on a fixed scale, no free text or documents), your segment, your startup’s stage where relevant and the indicative result. If you take the diagnostic without registering, your answers stay in your browser and we do not store them.',
            'If you arrived from a campaign, we store its labels (for example, the social network or campaign name) and the page you landed on, to learn which channels work.',
            'We store the consent version you accepted and the date. To limit abusive sign-ups we may store an encrypted value derived from your IP address, never the address itself.',
          ],
        },
        {
          heading: 'What we use it for',
          body: [
            'To confirm your registration with a welcome email, send you news about Business Passport and how Fondealo is developing, and better understand what registering businesses need.',
            'The diagnostic result is a self-assessment. We do not use it to verify your business, assess your credit or decide on financing.',
            'We do not sell your data or use it for third-party advertising.',
          ],
        },
        {
          heading: 'Who it is shared with',
          body: [
            'Only with the providers that run the list on our behalf: Vercel (site hosting), Neon (database) and Resend (email delivery). Their servers are in the United States, so your data is transferred there.',
            'We do not sell your data or share it with investors, funders or other companies.',
            'Your personal and tax data is not recorded on a blockchain.',
          ],
        },
        {
          heading: 'How long we keep it',
          body: [
            'For as long as early access lasts, or until you ask us to delete it, whichever comes first.',
          ],
        },
        {
          heading: 'Your rights',
          body: [
            'You can ask for a copy or a correction, for us to delete your data, object to its use or withdraw your consent at any time. To do so, reply to any of our emails.',
            'If you think we did not handle your request, you can file a complaint with Peru’s National Personal Data Protection Authority (Ministry of Justice and Human Rights).',
          ],
        },
        {
          heading: 'Scope',
          body: [
            'This version covers the public site and the early-access list. Before opening general access to the platform we will publish a full policy.',
          ],
        },
      ],
    },
    legal: {
      title: 'Legal notice',
      updated: 'Last updated: 15 November 2026',
      intro:
        'Fondealo is an early-access platform for startups and businesses to build their Business Passport.',
      sections: [
        {
          heading: 'What Fondealo is not',
          body: [
            'Fondealo is not a financial institution. It does not lend, invest or intermediate investments.',
            'It does not issue, structure or place securities or tokens, and does not provide investment advice.',
            'Having a Business Passport does not ensure financing, investors or a closed round.',
          ],
        },
        {
          heading: 'Illustrative content',
          body: [
            'Product views on this site are illustrative. They do not show real companies or checks that were carried out.',
          ],
        },
        {
          heading: 'Technology',
          body: [
            'Components built on Stellar are in a pilot stage and are not used in production.',
          ],
        },
      ],
    },
  },
};
