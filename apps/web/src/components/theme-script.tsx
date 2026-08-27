export const THEME_STORAGE_KEY = "lms-cps-theme";
export const PALETTE_STORAGE_KEY = "lms-cps-palette";

/**
 * The palettes, default first.
 *
 * `DEFAULT_PALETTE` is the one defined on bare `:root` in globals.css, so it
 * carries no `data-color-palette` attribute. Everything else is an override
 * block keyed by its id.
 */
export const COLOR_PALETTES = [
  { id: "amethyst", label: "Amethyst Glow" },
  { id: "evergreen", label: "Evergreen Horizon" },
  { id: "ocean", label: "Ocean Breeze" },
  { id: "sunset", label: "Sunset Ember" },
  { id: "rosewood", label: "Rosewood Bloom" },
] as const;

export type ColorPalette = (typeof COLOR_PALETTES)[number]["id"];

export const DEFAULT_PALETTE: ColorPalette = "amethyst";

/**
 * Applies the stored theme before first paint.
 *
 * This has to be a blocking inline script in <head>: React cannot help here,
 * because by the time it hydrates the browser has already painted, and a dark
 * user would watch the page flash white first. Reading `localStorage` throws in
 * some privacy modes, so the whole body is wrapped — a failed read must fall
 * back to the system preference, not break the document.
 */
const script = `
(function () {
  try {
    var root = document.documentElement;
    var theme = localStorage.getItem('${THEME_STORAGE_KEY}');
    if (!theme) {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;

    var palette = localStorage.getItem('${PALETTE_STORAGE_KEY}');
    if (palette && palette !== '${DEFAULT_PALETTE}') root.setAttribute('data-color-palette', palette);
  } catch (e) {}
})();
`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
