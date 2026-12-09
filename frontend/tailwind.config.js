/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    './index.html',
    './src/**/*.{vue,js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        background: "var(--background)",
        foreground: "var(--foreground)",
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        mint: {
          50: '#F0F8FA',
          100: '#D8EEF2',
          200: '#B3DCE5',
          300: '#7CC0D0',
          400: '#4FA4B8',
          500: '#16697A',
          600: '#125868',
          700: '#0E4654',
          800: '#0B3743',
          900: '#082A34',
          950: '#051B22',
        },
        navy: {
          50: '#F4F7FC',
          100: '#E8EEF8',
          600: '#0F3585',
          700: '#1B4087',
          800: '#112D63',
          900: '#0B1F44',
          950: '#07142B',
        },
        gold: {
          50: '#FCF8EE',
          100: '#F7ECD2',
          200: '#EED6A1',
          300: '#E0BC6B',
          400: '#D4A53E',
          500: '#C8942A',
          600: '#A47418',
          700: '#825910',
          950: '#3D2806',
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [],
}
