/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/template.html'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'sans-serif'],
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      spacing: {
        18: '4.5rem',
      },
      colors: {
        brand: {
          slate: '#2B3D4F',
          navy: '#1E293B',
          dark: '#0F172A',
          blue: '#2563EB',
          blueHover: '#1D4ED8',
          soft: '#EFF6FF',
          bg: '#F8FAFC',
          border: '#E2E8F0',
          muted: '#64748B',
          ink: '#12263A',
          deep: '#0B1928',
          steel: '#123A63',
          panel: '#3D5268',
          panelMid: '#465E76',
          panelEnd: '#3A5068',
          panelEdgeL: '#41576E',
          panelEdgeR: '#3C526A',
        },
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(15, 23, 42, 0.04), 0 1px 2px -1px rgba(15, 23, 42, 0.04)',
        'card-hover': '0 12px 24px -8px rgba(15, 23, 42, 0.08), 0 4px 8px -4px rgba(15, 23, 42, 0.04)',
        dropdown: '0 20px 35px -10px rgba(15, 23, 42, 0.12), 0 4px 12px -4px rgba(15, 23, 42, 0.06)',
      },
    },
  },
};
