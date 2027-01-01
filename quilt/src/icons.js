const paths = {
  undo: 'M9 5 3 11l6 6M4 11h10a6 6 0 0 1 6 6v2',
  redo: 'M15 5l6 6-6 6m5-6H10a6 6 0 0 0-6 6v2',
  rotate: 'M20 4v6h-6m6 0a8.5 8.5 0 1 0 .2 5',
  flip: 'M12 2v3m0 5v4m0 5v3M8 5 2 18h6zM16 5l6 13h-6z',
  clear: 'M16 3l5 5a2 2 0 0 1 0 3l-10 10H7l-5-5a2 2 0 0 1 0-3L13 3q1.5-1.5 3 0zM7 9l8 8m-5 4h12',
  check: 'M5 12l4 4L19 6',
  plus: 'M12 4v16M4 12h16',
  x: 'M6 6l12 12M18 6 6 18',
  basket: 'M2 10h20l-2.7 10H4.7L2 10zm3 0 5-7m9 7-5-7M9 14v2m6-2v2',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM9.2 9a2.85 2.85 0 1 1 4 2.7Q12 12.3 12 14m0 3v.2',
  map: 'M3 5q4-2 9 0 5-2 9 0v15q-4-2-9 0-5-2-9 0zM12 5v15M6 9h3m6 0h3M6 13h3m6 0h3',
  hand: 'M7 13V4a1.8 1.8 0 0 1 3.6 0v7-3a1.8 1.8 0 0 1 3.6 0v3-2a1.8 1.8 0 0 1 3.6 0v3-1a1.8 1.8 0 0 1 3.6 0v4a7 7 0 0 1-7 7H12q-3 0-6-4l-4-6q0-3 3-1l2 2',
}
export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
}
