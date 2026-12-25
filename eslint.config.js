//  @ts-check

import { tanstackConfig } from '@tanstack/eslint-config'

export default [
  ...tanstackConfig,
  {
    rules: {
      'import/no-cycle': 'off',
      'import/order': 'off',
      'sort-imports': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/require-await': 'off',
      'pnpm/json-enforce-catalog': 'off',
    },
  },
  // Colours come from theme tokens in src/styles.css (see docs/DESIGN.md).
  // Raw hex/rgb values and Tailwind palette classes such as `bg-white` or
  // `text-gray-500` skip dark mode and the brand palette.
  {
    files: ['src/**/*.{ts,tsx}'],
    // Licence-plate reference data copies real national colours; mail apps do
    // not know the theme tokens.
    ignores: [
      'src/lib/countries.ts',
      'src/lib/email-template.ts',
      'src/routeTree.gen.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['Literal[value', 'TemplateElement[value.raw'].flatMap((target) => [
          {
            selector: `${target}=/#[0-9a-fA-F]{3,8}\\b|\\b(rgba?|hsla?|oklch)\\(/]`,
            message:
              'Hardcoded colour: use a theme token, e.g. var(--border) or a token class.',
          },
          {
            selector: `${target}=/\\b(bg|text|border|ring|fill|stroke|from|via|to|outline|divide|decoration|shadow|caret)-(white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)\\b/]`,
            message:
              'Tailwind palette colour: use a semantic class such as bg-card, text-muted-foreground or bg-destructive.',
          },
        ]),
      ],
    },
  },
  {
    ignores: ['eslint.config.js', 'prettier.config.js'],
  },
]
