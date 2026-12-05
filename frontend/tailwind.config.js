/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        confirm: "#16a34a",
        unclear: "#d97706",
      },
    },
  },
  plugins: [],
};
