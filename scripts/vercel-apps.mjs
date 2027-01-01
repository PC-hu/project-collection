import { execFileSync } from 'node:child_process'
import { accessSync, cpSync, mkdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const apps = [
  { directory: 'quilt', slug: 'quilt', output: 'dist' },
  { directory: 'echoes-of-the-isles', slug: 'echoes-of-the-isles', output: 'dist' },
  { directory: 'shanghai-open-world', slug: 'shanghai-open-world', output: 'dist' },
  { directory: 'chengkan', slug: 'chengkan', output: 'dist' },
  { directory: 'shenzhen-navigation', slug: 'shenzhen-navigation', output: 'dist' },
  { directory: 'P2PTransfer', slug: 'p2p-transfer', output: 'dist' },
  { directory: 'SramLab', slug: 'sram-lab', output: 'dist' },
  { directory: 'universe-scale-lab', slug: 'universe-scale-lab', output: 'dist' },
  { directory: 'PelicanRide', slug: 'pelican-ride', output: 'dist' },
  { directory: 'PensiveAngel', slug: 'pensive-angel', output: 'dist' },
  { directory: 'OrbitalArchive', slug: 'orbital-archive', output: 'dist' },
  { directory: 'AegisFlagship', slug: 'aegis-flagship', output: 'dist' },
  { directory: 'HelicopterLab', slug: 'helicopter-lab', output: 'dist' },
  { directory: 'Aurelia', slug: 'aurelia', output: 'dist' },
  { directory: 'MechanicalWatch', slug: 'mechanical-watch', output: 'dist' },
  { directory: 'OrbitalFleet', slug: 'orbital-fleet', output: 'dist' },
  { directory: 'BaoanLive', slug: 'baoan-live', output: 'dist' },
  { directory: 'ChipAssembly', slug: 'chip-assembly', output: 'dist' },
  { directory: "TideS1", slug: "tide-s1", output: "dist" },
  { directory: 'money-creation-lab', slug: 'money-creation-lab', output: 'dist' },
  { directory: 'three-body-lab', slug: 'three-body-lab', output: 'dist' },
  { directory: 'travel-aa-ledger', slug: 'travel-aa-ledger', output: 'dist' },
]

const root = new URL('../', import.meta.url)
const dist = new URL('dist/', root)
const command = process.argv[2]
const npm = process.env.npm_execpath

if (!npm || !['install', 'build'].includes(command)) {
  throw new Error('Run npm run install:apps or npm run build from the repository root.')
}

for (const { directory, slug, output } of apps) {
  const cwd = new URL(`${directory}/`, root)
  const args = command === 'install' ? ['ci', '--include=dev'] : ['run', 'build']
  execFileSync(process.execPath, [npm, ...args], {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, APP_BASE_PATH: `/${slug}/` },
  })
  if (command === 'build') accessSync(new URL(`${output}/index.html`, cwd))
}

if (command === 'build') {
  rmSync(dist, { recursive: true, force: true })
  mkdirSync(dist, { recursive: true })
  cpSync(new URL('Portal/', root), new URL('portal/', dist), { recursive: true })
  for (const { directory, slug, output } of apps) {
    const source = fileURLToPath(new URL(`${directory}/${output}/`, root))
    const destination = fileURLToPath(new URL(`${slug}/`, dist))
    cpSync(source, destination, { recursive: true })
  }
}
