import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#090d16',
          900: '#0f1624',
          850: '#151e30',
          800: '#1c263b',
        },
        pitch: {
          900: '#062c1b',
          700: '#0f5132',
          600: '#157347',
          500: '#1ea968',
        },
        live: {
          400: '#a3e635',
          500: '#84cc16',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
