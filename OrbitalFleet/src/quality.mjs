// Fixed user-selected render presets. None depends on motion or GPU timings.
export const QUALITY = Object.freeze({
  ultra: Object.freeze({ dpr: 4, width: 3840, height: 2160, multisample: true }),
  high: Object.freeze({ dpr: 1.6, width: 2880, height: 1800, multisample: true }),
  balanced: Object.freeze({ dpr: 1, width: 1440, height: 900, multisample: true }),
  low: Object.freeze({ dpr: 1, width: 800, height: 600, multisample: false })
})

export function renderQuality(name, dpr, width, height) {
  const preset = Object.hasOwn(QUALITY,name) ? QUALITY[name] : QUALITY.high
  return {
    pixelRatio: Math.min(dpr,preset.dpr,preset.width/Math.max(1,width),preset.height/Math.max(1,height)),
    multisample: preset.multisample
  }
}
