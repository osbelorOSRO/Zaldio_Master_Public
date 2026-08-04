import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

const config: Config = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],

  // Activa dark mode por clase — permite toggle programático
  darkMode: "class",

  safelist: [
    // Colores dinámicos usados en componentes de estado/score
    "bg-[#CDFDD1]", "bg-[#57E56A]", "bg-[#45B954]",
    "bg-[#338F40]", "bg-[#23682C]", "bg-[#13421A]", "bg-[#062009]",
    "text-white", "text-black",
  ],

  theme: {
    extend: {
      // ── Tipografía ──────────────────────────────────────────────
      fontFamily: {
        sans:       ["Poppins", "sans-serif"],
        montserrat: ["Poppins", "sans-serif"], // alias compatibilidad
      },

      // ── Colores — convención shadcn/ui ───────────────────────────
      // Todos apuntan a CSS variables → un solo cambio en globals.css
      // propaga a todo el sistema, incluyendo light mode.
      //
      // Los tokens que alguna clase usa con opacidad (p.ej. `bg-primary/10`)
      // se guardan en globals.css como canales "R G B" (no hex) y se envuelven
      // acá en rgb(var(--x) / <alpha-value>) — es lo que le permite a Tailwind
      // inyectar el canal alfa real. Sin este wrapper, Tailwind no genera
      // NINGUNA regla para `token/NN` (ver globals.css para el detalle).
      colors: {
        // ── Tokens estándar ──
        background: "rgb(var(--background) / <alpha-value>)",
        foreground: "rgb(var(--foreground) / <alpha-value>)",

        card: {
          DEFAULT:    "rgb(var(--card) / <alpha-value>)",
          foreground: "var(--card-foreground)",
        },
        popover: {
          DEFAULT:    "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        primary: {
          DEFAULT:    "rgb(var(--primary) / <alpha-value>)",
          foreground: "var(--primary-foreground)",
          hover:      "var(--primary-hover)",
        },
        secondary: {
          DEFAULT:    "rgb(var(--secondary) / <alpha-value>)",
          foreground: "var(--secondary-foreground)",
        },
        muted: {
          DEFAULT:    "rgb(var(--muted) / <alpha-value>)",
          foreground: "rgb(var(--muted-foreground) / <alpha-value>)",
        },
        accent: {
          DEFAULT:    "var(--accent)",
          foreground: "var(--accent-foreground)",
        },
        destructive: {
          DEFAULT:    "rgb(var(--destructive) / <alpha-value>)",
          foreground: "var(--destructive-foreground)",
        },
        success: {
          DEFAULT:    "rgb(var(--success) / <alpha-value>)",
          foreground: "var(--success-foreground)",
        },
        warning: {
          DEFAULT:    "rgb(var(--warning) / <alpha-value>)",
          foreground: "var(--warning-foreground)",
        },
        border:  "rgb(var(--border) / <alpha-value>)",
        "border-primary": "var(--border-primary)",
        input:   "rgb(var(--input) / <alpha-value>)",
        ring:    "var(--ring)",

        // ── Aliases de compatibilidad (NO usar en código nuevo) ──
        // Todos resuelven, directa o indirectamente, a uno de los tokens de
        // arriba — mismo wrapper rgb(.../<alpha-value>) por la misma razón.
        fondoPagina:    "rgb(var(--fondoPagina) / <alpha-value>)",
        fondoCard:      "rgb(var(--fondoCard) / <alpha-value>)",
        fondoClient:    "rgb(var(--fondoClient) / <alpha-value>)",
        fondoSection:   "rgb(var(--fondoSection) / <alpha-value>)",
        azulPrimario:   "rgb(var(--azulPrimario) / <alpha-value>)",
        azulOscuro:     "rgb(var(--azulOscuro) / <alpha-value>)",
        textoClaro:      "rgb(var(--textoClaro) / <alpha-value>)",
        textoOscuro:     "rgb(var(--textoOscuro) / <alpha-value>)",
        textoSecundario: "rgb(var(--textoSecundario) / <alpha-value>)",
        textoTimestamp:  "rgb(var(--textoTimestamp) / <alpha-value>)",
        textoInput:     "rgb(var(--textoInput) / <alpha-value>)",
        textoOutput:    "rgb(var(--textoOutput) / <alpha-value>)",
        textoTag:       "rgb(var(--textoTag) / <alpha-value>)",
        fondoInput:     "rgb(var(--fondoInput) / <alpha-value>)",
        fondoOutput:    "rgb(var(--fondoOutput) / <alpha-value>)",
        borde:          "rgb(var(--borde) / <alpha-value>)",
      },

      // ── Radios ───────────────────────────────────────────────────
      borderRadius: {
        sm:   "var(--radius-sm)",
        md:   "var(--radius-md)",
        lg:   "var(--radius-lg)",
        xl:   "var(--radius-xl)",
        full: "var(--radius-full)",
      },

      // ── Animaciones ──────────────────────────────────────────────
      animation: {
        "fade-in":  "fadeIn 0.2s ease-out",
        "slide-up": "slideUp 0.25s ease-out",
      },
      keyframes: {
        fadeIn: {
          "0%":   { opacity: "0", transform: "translateY(-5px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        slideUp: {
          "0%":   { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },

  plugins: [
    // ── Utilidades glass ──────────────────────────────────────────
    plugin(({ addUtilities }) => {
      addUtilities({
        // Uso: className="glass-sm rounded-xl p-4"
        ".glass-sm": {
          "background-color": "var(--glass-bg-sm)",
          "border":           "1px solid var(--glass-border)",
        },
        ".glass-md": {
          "background-color": "var(--glass-bg-md)",
          "border":           "1px solid var(--glass-border)",
        },
        ".glass-lg": {
          "background-color": "var(--glass-bg-lg)",
          "border":           "1px solid var(--glass-border)",
        },
        // Fondo de app con gradiente radial
        // Uso: className="bg-app min-h-screen"
        ".bg-app": {
          "background":       "var(--gradient-bg)",
          "background-color": "var(--background)",
        },
      });
    }),
  ],
};

export default config;
