export const DEFAULT_THEME = { primary_color: '#8E5F62', secondary_color: '#E9D8CC', accent_color: '#B39560', background_color: '#FAF7F3' }
export const PALETTES = [
  { name: 'Rosé Atelier', ...DEFAULT_THEME },
  { name: 'Champagne', primary_color: '#7D6548', secondary_color: '#EDE0C8', accent_color: '#B99B62', background_color: '#FBF8F2' },
  { name: 'Nude', primary_color: '#8A5F4D', secondary_color: '#EBD9CF', accent_color: '#B08D6A', background_color: '#FAF6F3' },
  { name: 'Malva', primary_color: '#6F4E63', secondary_color: '#E6DAE1', accent_color: '#AD9066', background_color: '#FAF8F8' },
  { name: 'Grafite & ouro', primary_color: '#3B3533', secondary_color: '#E7E0D8', accent_color: '#B39560', background_color: '#FAF9F6' },
]

// Escolhe texto claro ou escuro pelo contraste com a cor
export function textOn(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.06 ? '#FFFFFF' : '#2B2422'
}

export const themeVars = t => ({
  '--primary': t.primary_color, '--on-primary': textOn(t.primary_color),
  '--secondary': t.secondary_color, '--accent': t.accent_color, '--bg': t.background_color,
})
export function applyTheme(theme) {
  const vars = themeVars({ ...DEFAULT_THEME, ...theme })
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', vars['--bg'])
}
