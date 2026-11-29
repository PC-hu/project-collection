const [major, minor] = process.versions.node.split('.').map(Number)

if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Codex Relay needs Node.js 22.13 or later. Current version: ${process.version}.`)
  console.error('Select a supported version on PATH, then run the command again.')
  process.exit(1)
}
