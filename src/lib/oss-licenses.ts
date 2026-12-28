export type OssLicense = {
  name: string
  version: string
  license: string
  url: string
}

export const runtimeLicenses: OssLicense[] = [
  {
    name: '@aws-sdk/client-s3',
    version: '3.1194.0',
    license: 'Apache-2.0',
    url: 'https://github.com/aws/aws-sdk-js-v3/tree/main/clients/client-s3',
  },
  {
    name: '@base-ui/react',
    version: '1.9.0',
    license: 'MIT',
    url: 'https://base-ui.com',
  },
  {
    name: '@fontsource-variable/albert-sans',
    version: '5.3.1',
    license: 'OFL-1.1',
    url: 'https://fontsource.org/fonts/albert-sans',
  },
  {
    name: '@fontsource-variable/inter',
    version: '5.3.2',
    license: 'OFL-1.1',
    url: 'https://fontsource.org/fonts/inter',
  },
  {
    name: '@keyline-icons/react',
    version: '1.8.0',
    license: 'MIT',
    url: 'https://keylineicons.com',
  },
  {
    name: '@tailwindcss/vite',
    version: '4.3.3',
    license: 'MIT',
    url: 'https://tailwindcss.com',
  },
  {
    name: '@tanstack/react-devtools',
    version: '0.10.14',
    license: 'MIT',
    url: 'https://tanstack.com/devtools',
  },
  {
    name: '@tanstack/react-form',
    version: '1.33.5',
    license: 'MIT',
    url: 'https://tanstack.com/form',
  },
  {
    name: '@tanstack/react-router',
    version: '1.170.46',
    license: 'MIT',
    url: 'https://tanstack.com/router',
  },
  {
    name: '@tanstack/react-router-devtools',
    version: '1.167.2',
    license: 'MIT',
    url: 'https://tanstack.com/router',
  },
  {
    name: '@tanstack/react-start',
    version: '1.169.4',
    license: 'MIT',
    url: 'https://tanstack.com/start',
  },
  {
    name: '@tanstack/react-table',
    version: '9.3.1',
    license: 'MIT',
    url: 'https://tanstack.com/table',
  },
  {
    name: 'bcrypt',
    version: '6.0.0',
    license: 'MIT',
    url: 'https://github.com/kelektiv/node.bcrypt.js',
  },
  {
    name: 'class-variance-authority',
    version: '0.7.1',
    license: 'Apache-2.0',
    url: 'https://github.com/joe-bell/cva#readme',
  },
  {
    name: 'cn',
    version: '0.5.2',
    license: 'MIT',
    url: 'https://github.com/shadcn-ui/cn',
  },
  {
    name: 'drizzle-kit',
    version: '0.31.11',
    license: 'MIT',
    url: 'https://orm.drizzle.team',
  },
  {
    name: 'drizzle-orm',
    version: '0.45.4',
    license: 'Apache-2.0',
    url: 'https://orm.drizzle.team',
  },
  {
    name: 'fflate',
    version: '0.8.4',
    license: 'MIT',
    url: 'https://github.com/101arrowz/fflate',
  },
  {
    name: 'i18next',
    version: '26.6.0',
    license: 'MIT',
    url: 'https://www.i18next.com',
  },
  {
    name: 'marked',
    version: '18.4.4',
    license: 'MIT',
    url: 'https://marked.js.org',
  },
  {
    name: 'nodemailer',
    version: '11.1.0',
    license: 'MIT-0',
    url: 'https://nodemailer.com',
  },
  {
    name: 'pg',
    version: '8.23.1',
    license: 'MIT',
    url: 'https://github.com/brianc/node-postgres',
  },
  {
    name: 'react',
    version: '19.3.1',
    license: 'MIT',
    url: 'https://react.dev',
  },
  {
    name: 'react-dom',
    version: '19.3.1',
    license: 'MIT',
    url: 'https://react.dev',
  },
  {
    name: 'react-i18next',
    version: '17.1.10',
    license: 'MIT',
    url: 'https://github.com/i18next/react-i18next',
  },
  {
    name: 'read-excel-file',
    version: '9.3.32',
    license: 'MIT',
    url: 'https://gitlab.com/catamphetamine/read-excel-file',
  },
  {
    name: 'shadcn',
    version: '4.24.1',
    license: 'MIT',
    url: 'https://ui.shadcn.com',
  },
  {
    name: 'srvx',
    version: '1.0.11',
    license: 'MIT',
    url: 'https://srvx.h3.dev',
  },
  {
    name: 'tailwindcss',
    version: '4.3.3',
    license: 'MIT',
    url: 'https://tailwindcss.com',
  },
  {
    name: 'tsx',
    version: '4.23.15',
    license: 'MIT',
    url: 'https://github.com/privatenumber/tsx',
  },
  {
    name: 'tw-animate-css',
    version: '1.4.0',
    license: 'MIT',
    url: 'https://github.com/Wombosvideo/tw-animate-css#readme',
  },
  {
    name: 'write-excel-file',
    version: '4.1.23',
    license: 'MIT',
    url: 'https://gitlab.com/catamphetamine/write-excel-file',
  },
  {
    name: 'zod',
    version: '4.6.7',
    license: 'MIT',
    url: 'https://zod.dev',
  },
  {
    name: 'zip-stream',
    version: '7.0.5',
    license: 'MIT',
    url: 'https://github.com/archiverjs/node-zip-stream',
  },
]

export const devLicenses: OssLicense[] = [
  {
    name: '@tanstack/devtools-vite',
    version: '0.8.6',
    license: 'MIT',
    url: 'https://tanstack.com/devtools',
  },
  {
    name: '@tanstack/eslint-config',
    version: '0.4.0',
    license: 'MIT',
    url: 'https://tanstack.com/config',
  },
  {
    name: '@tanstack/router-cli',
    version: '1.167.46',
    license: 'MIT',
    url: 'https://tanstack.com/router',
  },
  {
    name: '@types/bcrypt',
    version: '6.0.0',
    license: 'MIT',
    url: 'https://github.com/DefinitelyTyped/DefinitelyTyped',
  },
  {
    name: '@types/node',
    version: '22.20.5',
    license: 'MIT',
    url: 'https://github.com/DefinitelyTyped/DefinitelyTyped',
  },
  {
    name: '@types/pg',
    version: '8.23.1',
    license: 'MIT',
    url: 'https://github.com/DefinitelyTyped/DefinitelyTyped',
  },
  {
    name: '@types/react',
    version: '19.3.0',
    license: 'MIT',
    url: 'https://github.com/DefinitelyTyped/DefinitelyTyped',
  },
  {
    name: '@types/react-dom',
    version: '19.3.0',
    license: 'MIT',
    url: 'https://github.com/DefinitelyTyped/DefinitelyTyped',
  },
  {
    name: '@vitejs/plugin-react',
    version: '6.1.2',
    license: 'MIT',
    url: 'https://github.com/vitejs/vite-plugin-react',
  },
  {
    name: 'eslint',
    version: '9.39.5',
    license: 'MIT',
    url: 'https://eslint.org',
  },
  {
    name: 'prettier',
    version: '3.9.10',
    license: 'MIT',
    url: 'https://prettier.io',
  },
  {
    name: 'typescript',
    version: '6.0.3',
    license: 'Apache-2.0',
    url: 'https://www.typescriptlang.org',
  },
  {
    name: 'vite',
    version: '8.4.6',
    license: 'MIT',
    url: 'https://vite.dev',
  },
]
