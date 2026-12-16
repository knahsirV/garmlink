/** @type {import('tailwindcss').Config} */
const v = n => `var(--${n})`;
module.exports = {
  // The app's own stylesheet does the styling; Tailwind only serves the library's
  // components, so its page reset stays off.
  corePlugins: { preflight: false },
  content: ["./src/components/**/*.tsx"],
  theme: { extend: { colors: {
    background: v("surface"), foreground: v("text"), border: v("border"), input: v("border-strong"), ring: v("accent"),
    primary: { DEFAULT: v("text"), foreground: v("bg") }, secondary: { DEFAULT: v("surface-2"), foreground: v("text") },
    muted: { DEFAULT: v("surface-2"), foreground: v("text-muted") }, accent: { DEFAULT: v("surface"), foreground: v("text") },
    destructive: { DEFAULT: v("accent"), foreground: v("bg") },
  } } },
  plugins: [],
};
