import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

// Runs against the built dist (npm run build), the way the packed tarball is made.
test('the tarball carries the licence notice of the inlined packages', () => {
  const [{ files }] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' }))
  expect(files.map((f: { path: string }) => f.path)).toContain('dist/THIRD-PARTY-LICENSES.txt')
})
