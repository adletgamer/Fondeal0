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
      updated: 'Última actualización: 8 de noviembre de 2026',
      intro:
        'Esta página explica qué datos recoge este sitio y la lista de acceso anticipado de Fondealo, para qué los usamos y cómo puedes pedir que los borremos.',
      sections: [
        {
          heading: 'Qué datos recogemos',
          body: [
            'Cuando te unes a la lista guardamos tu nombre, tu correo, tu perfil y el país de constitución de tu empresa. Si los indicas, también el nombre de tu empresa y tu interés en una entrevista.',
            'Guardamos la versión del consentimiento que aceptaste y la fecha. Para limitar registros abusivos podemos guardar un valor cifrado derivado de tu dirección IP, nunca la dirección en sí.',
          ],
        },
        {
          heading: 'Para qué los usamos',
          body: [
            'Para confirmar tu registro con un correo de bienvenida, avisarte del acceso anticipado y, solo si lo marcaste, invitarte a una entrevista.',
            'No vendemos tus datos ni los usamos para publicidad de terceros.',
          ],
        },
        {
          heading: 'Con quién se comparten',
          body: [
            'Solo con los proveedores que nos prestan alojamiento, base de datos y envío de correo, y únicamente para operar la lista.',
            'Tus datos personales y tributarios no se registran en blockchain.',
          ],
        },
        {
          heading: 'Tus derechos',
          body: [
            'Puedes pedir una copia, una corrección o que borremos tus datos cuando quieras. Para hacerlo, responde a cualquiera de nuestros correos.',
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
      updated: 'Última actualización: 8 de noviembre de 2026',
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
      updated: 'Last updated: 8 November 2026',
      intro:
        'This page explains what data this site and the Fondealo early-access list collect, what we use it for and how you can ask us to delete it.',
      sections: [
        {
          heading: 'What we collect',
          body: [
            'When you join the list we store your name, your email, your profile and your company’s country of incorporation. If you provide them, also your company’s name and your interest in an interview.',
            'We store the consent version you accepted and the date. To limit abusive sign-ups we may store an encrypted value derived from your IP address, never the address itself.',
          ],
        },
        {
          heading: 'What we use it for',
          body: [
            'To confirm your registration with a welcome email, tell you about early access and, only if you ticked the box, invite you to an interview.',
            'We do not sell your data or use it for third-party advertising.',
          ],
        },
        {
          heading: 'Who it is shared with',
          body: [
            'Only with the providers that give us hosting, database and email delivery, and only to run the list.',
            'Your personal and tax data is not recorded on a blockchain.',
          ],
        },
        {
          heading: 'Your rights',
          body: [
            'You can ask for a copy, a correction or for us to delete your data at any time. To do so, reply to any of our emails.',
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
      updated: 'Last updated: 8 November 2026',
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
