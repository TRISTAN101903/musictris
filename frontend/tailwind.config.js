import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Nền: đen ấm, phẳng (không còn xanh-tím neon)
        amoled: '#0b0b0e',
        obsidian: '#141418',
        surface: '#1c1c22',
        // Một màu nhấn duy nhất (tím dịu). Các tên cũ giữ lại để không phải sửa hàng trăm chỗ.
        purple: { electric: '#9b8afb' },
        pink: { neon: '#e8788a', 200: '#f6cfd6' },
        cyan: {
          prism: '#9b8afb',
          200: '#ddd7ff',
          300: '#c3baff',
          400: '#ab9efc',
          500: '#9b8afb',
          600: '#8070e6',
        },
        // Xám trung tính thay cho slate xanh
        slate: colors.zinc,
      },
      fontFamily: {
        display: ['"Be Vietnam Pro"', 'system-ui', 'sans-serif'],
        sans: ['"Be Vietnam Pro"', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        glow: '0 6px 20px -10px rgba(0, 0, 0, 0.7)',
        pinkGlow: '0 6px 20px -10px rgba(0, 0, 0, 0.7)',
        cyanGlow: '0 6px 20px -10px rgba(0, 0, 0, 0.7)',
      },
    },
  },
  plugins: [],
};
