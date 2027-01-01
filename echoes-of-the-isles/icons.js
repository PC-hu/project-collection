const paths = {
  team: 'M13 4a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20v-3c0-7 14-7 14 0v3zM16 2a4 4 0 0 1 0 8M18 13q5 0 4 7h-3',
  full: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  book: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15M5 8l4 1M5 12l4 1M15 9l4-1',
  sound: 'M3 9h4l6-5v16l-6-5H3ZM16 8q4 4 0 8M19 5q6 7 0 14',
  mute: 'M3 9h4l6-5v16l-6-5H3ZM17 9l5 6M17 15l5-6',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',
  menu: 'M4 6h16M4 12h16M4 18h16',
  sword: 'M8 13L17 3l5-1-1 5-10 10M5 11l8 8M8.5 15.5L3 21M2 19l3 3M11 13l8-8',
  star: 'M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3',
  dash: 'M1 9h10L8 5h6l8 7-8 7H8l3-4H3M5 12h11',
  wings: 'M12 16Q11 6 1 4l3 8 5 3-4-1 3 4 4 2 4-2 3-4-4 1 5-3 3-8Q13 6 12 16Z',
}
export const icon = (id) =>
  '<svg aria-hidden="true" viewBox="0 -1 24 26" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  paths[id] +
  '"/></svg>'
export const avatar = (id, cls = '') =>
  '<i class="avatar ' +
  cls +
  '" style="--x:' +
  (id % 3) * 50 +
  '%;--y:' +
  Math.floor(id / 3) * 100 +
  '%"></i>'
export function decorate() {
  document.querySelectorAll('u[i]').forEach((el) => (el.innerHTML = icon(el.getAttribute('i'))))
  for (let i = 0; i < 48; i++) {
    const dot = document.createElement('i'),
      size = Math.random() * 4 + 1
    dot.style.cssText =
      'left:' +
      Math.random() * 100 +
      '%;top:' +
      Math.random() * 121 +
      '%;width:' +
      size +
      'px;height:' +
      size +
      'px;animation-duration:' +
      (6 + Math.random() * 9) +
      's;animation-delay:-' +
      Math.random() * 19 +
      's'
    document.getElementById('dust').appendChild(dot)
  }
}
