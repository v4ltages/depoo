import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const LICENSES_FILE = 'third-party-licenses.md'

/**
 * Vite lists the licenses of the JavaScript sent to browsers. This adds the
 * fonts and styles, whose licenses also have to travel with them.
 */
function styleLicenses(): Plugin {
  const packages = [
    '@fontsource-variable/albert-sans',
    '@fontsource-variable/inter',
    'shadcn',
    'tailwindcss',
    'tw-animate-css',
  ]
  return {
    name: 'depoo:style-licenses',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const file = Object.values(bundle).find(
          ({ fileName }) => fileName === LICENSES_FILE,
        )
        if (file?.type !== 'asset') return
        const texts = packages.map((name) => {
          const read = (path: string) =>
            readFileSync(
              new URL(`node_modules/${name}/${path}`, import.meta.url),
              'utf8',
            )
          const { version, license } = JSON.parse(read('package.json'))
          const text = ['LICENSE', 'LICENSE.md'].flatMap((path) => {
            try {
              return [read(path).trim()]
            } catch {
              return []
            }
          })[0]
          if (!text) throw new Error(`${name} has no license file`)
          return `## ${name} - ${version} (${license})\n\n${text}\n`
        })
        // This package leaves out its license file.
        const icons = readFileSync(
          new URL('scripts/licenses/keyline-icons.txt', import.meta.url),
          'utf8',
        )
        const libraries = String(file.source)
          .trim()
          .replace(/^## @keyline-icons\/react .*$/m, (h) => `${h}\n\n${icons}`)
        for (const [, name] of libraries.matchAll(
          /^## (.+)\n+(?=## |$(?!\n))/gm,
        ))
          this.warn(`No license text for ${name}`)
        file.source = `${libraries}\n\n${texts.join('\n')}`
      },
    },
  }
}

const config = defineConfig({
  build: { license: { fileName: LICENSES_FILE } },
  resolve: { tsconfigPaths: true },
  server: {
    fs: {
      // The dev server serves the project folder; keep uploads and
      // credentials out of reach. Production only serves dist/client.
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key}',
        '**/uploads/**',
        '**/docker-compose*.yml',
        '**/drizzle.config.ts',
      ],
    },
  },
  plugins: [
    // The event bus opens a second port where any website could send commands,
    // including one that installs packages. Keep it off.
    devtools({ eventBusConfig: { enabled: false } }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
    styleLicenses(),
  ],
})

export default config
