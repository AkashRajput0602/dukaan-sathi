/** Dukaan Saathi tokens. Green, red and amber are reserved for success, error and attention. */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#14213D', 900: '#1B2A4A', 800: '#33415F', 700: '#55617C', 100: '#E6E9EF', 50: '#F6F7F9' },
        brand: { 700: '#163F94', 600: '#1D52BC', 500: '#2F68D8', 100: '#E7EEFB', 50: '#F2F6FD' },
        gain: { 600: '#0B7350', 100: '#E0F3EA' },
        loss: { 600: '#B42D3F', 100: '#FBE9EB' },
        due: { 600: '#8F5A08', 100: '#FDF1D8' },
      },
      fontFamily: { sans: ['system-ui', 'Segoe UI', 'Roboto', 'Noto Sans', 'Noto Sans Devanagari', 'Noto Sans Kannada', 'Nirmala UI', 'sans-serif'] },
    },
  },
  plugins: [],
};
