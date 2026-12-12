import { refs } from './data.js'

export const min = refs[0].x
export const max = refs.at(-1).x
export const home = refs.find(r => r.id === 'earth').x
export const clamp = x => Math.min(max, Math.max(min, x))
export const fraction = x => (clamp(x) - min) / (max - min)
export const fromFraction = t => t <= 0 ? min : t >= 1 ? max : min + (max - min) * t
export const project = (m, x, width) => width * m / 10 ** x
export const nearest = x => refs.reduce((a,b) => Math.abs(a.x-x) <= Math.abs(b.x-x) ? a : b)
export const pinch = (x, first, now) => clamp(x + Math.log10(first / now))
export const smooth = (x, target, dt) => Math.abs(x-target) < 1e-5 ? target :
  target + (x-target) * Math.exp(-dt / 82)

export function superscript(number) {
  return String(number).replace(/[-.0-9]/g, c => '⁻·⁰¹²³⁴⁵⁶⁷⁸⁹'['-.0123456789'.indexOf(c)])
}

const units = ['fm','pm','nm','μm','mm','m','km']
export function metric(m) {
  const rounded = Number(m.toPrecision(5))
  if (rounded < 1e-15 || rounded >= 1e9) {
    const [value, power] = rounded.toExponential().split('e')
    return `${value} × 10${superscript(Number(power))} m`
  }
  const index = Math.min(1, Math.floor(Math.log10(rounded) / 3))
  return (rounded / 10 ** (index*3)).toLocaleString('en-US', {maximumSignificantDigits: 5}) + ' ' + units[5 + index]
}
