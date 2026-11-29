/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{ts,tsx,html}'],
  darkMode: 'media',
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        border: 'var(--border)',
        text: 'var(--text)',
        muted: 'var(--muted)',
        accent: 'var(--accent)',
        'accent-soft': 'var(--accent-soft)',
        ondevice: 'var(--ondevice)',
        cloud: 'var(--cloud)',
        'risk-low': 'var(--risk-low)',
        'risk-med': 'var(--risk-med)',
        'risk-high': 'var(--risk-high)',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      fontSize: {
        caption: '12px',
        body: '14px',
        subtitle: '16px',
        'screen-title': '20px',
        'risk-num': '28px',
      },
      borderRadius: {
        card: '12px',
        input: '8px',
        chip: '999px',
      },
      spacing: {
        'screen-pad': '16px',
        'card-pad': '14px',
      },
    },
  },
  plugins: [],
};

