// The standalone bundles inline tsParticles and the icon paths, and a licence notice has to travel with the copies.
// esbuild drops comments from the bundle and the sources carry none, so the notices come from the LICENSE files of the inlined packages.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const root = new URL('..', import.meta.url).pathname
const { dependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

const packageDir = (name, from) => dirname(require.resolve(`${name}/package.json`, { paths: [from] }))

const seen = new Map()
const visit = (name, from) => {
  if (seen.has(name)) return
  const dir = packageDir(name, from)
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  seen.set(name, { dir, license: pkg.license })
  for (const dep of Object.keys(pkg.dependencies ?? {})) visit(dep, dir)
}
for (const name of Object.keys(dependencies)) visit(name, root)
seen.set('@tabler/icons', { dir: packageDir('@tabler/icons', root) })

// Not a dependency: the snowflake outlines in src/glyphs.ts are copied from it, so its licence is vendored.
const vendored = [['magic-snowflakes', join(root, 'licenses/magic-snowflakes.txt')]]

const groups = new Map()
const files = [...[...seen].map(([name, { dir }]) => [name, join(dir, 'LICENSE')]), ...vendored]
for (const [name, file] of files) {
  if (!existsSync(file)) throw new Error(`${name} has no LICENSE file`)
  const text = readFileSync(file, 'utf8').trim()
  groups.set(text, [...(groups.get(text) ?? []), name])
}

const parts = [
  'Third-party licences of what snow-seasons inlines into its standalone bundles.',
  'The heading piles follow an idea from "Catchy snow text and elements" by codump, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/); the code is original.'
]
for (const [text, names] of groups) parts.push(`${'-'.repeat(72)}\n${names.sort().join(', ')}\n\n${text}`)

mkdirSync(join(root, 'dist'), { recursive: true })
writeFileSync(join(root, 'dist/THIRD-PARTY-LICENSES.txt'), `${parts.join('\n\n')}\n`)
