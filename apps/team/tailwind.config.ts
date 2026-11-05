import type { Config } from 'tailwindcss';
import web from '../web/tailwind.config';

const config: Config = {
  ...web,
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
};

export default config;
