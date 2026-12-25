// Rewrites lucide-react imports in src/ to @keyline-icons/react, then
// uninstalls lucide-react. Run after every `npx shadcn add`.
//
// Keyline is a lucide-react drop-in (same component names), except:
//   Loader2Icon / Loader2  ->  LoaderCircleIcon / LoaderCircle
import { execSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = join(process.cwd(), 'src')
const EXTENSIONS = new Set(['.ts', '.tsx'])

function walk(dir) {
  const files = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walk(path))
    else if (EXTENSIONS.has(entry.name.slice(entry.name.lastIndexOf('.'))))
      files.push(path)
  }
  return files
}

let changed = 0
for (const file of walk(SRC)) {
  const text = readFileSync(file, 'utf8')
  if (!text.includes('lucide-react')) continue
  const next = text
    .replace(/from ["']lucide-react["']/g, 'from "@keyline-icons/react"')
    .replace(/\bLoader2Icon\b/g, 'LoaderCircleIcon')
    .replace(/\bLoader2\b/g, 'LoaderCircle')
  if (next !== text) {
    writeFileSync(file, next)
    changed++
    console.log(`keyline: rewrote ${file}`)
  }
}

if (changed === 0) {
  console.log('keyline: no lucide-react imports found, nothing to do')
} else {
  execSync('npm uninstall lucide-react', { stdio: 'inherit' })
  console.log(`keyline: rewrote ${changed} file(s) to @keyline-icons/react`)
}
