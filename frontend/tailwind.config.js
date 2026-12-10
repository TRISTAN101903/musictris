/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        amoled: '#030306',
        obsidian: '#0A0A12',
        surface: '#121220',
        purple: {
          electric: '#8B5CF6',
        },
        pink: {
          neon: '#EC4899',
        },
        cyan: {
          prism: '#06B6D4',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 36px -8px rgba(139, 92, 246, 0.45)',
        pinkGlow: '0 0 28px -6px rgba(236, 72, 153, 0.4)',
        cyanGlow: '0 0 28px -6px rgba(6, 182, 212, 0.4)',
      },
    },
  },
  plugins: [],
};
