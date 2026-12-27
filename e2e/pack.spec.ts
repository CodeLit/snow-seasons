import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

// Runs against the built dist (npm run build), the way the packed tarball is made.
test('the tarball carries the licence notice of the inlined packages', () => {
  const [{ files }] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' }))
  expect(files.map((f: { path: string }) => f.path)).toContain('dist/THIRD-PARTY-LICENSES.txt')
  const text = readFileSync('dist/THIRD-PARTY-LICENSES.txt', 'utf8')
  for (const name of ['@tsparticles/engine', '@tabler/icons', 'magic-snowflakes']) expect(text).toContain(name)
})
