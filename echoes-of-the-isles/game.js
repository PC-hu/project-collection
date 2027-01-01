import { createView } from './view.js'
import { mountAtelier, closeAtelier } from './atelier.js'
import { height } from './land.js'
import { drawChart, renderMap } from './map.js'
import {
  people,
  places,
  feathers,
  strands,
  prologue,
  intro,
  before,
  after,
  guard,
  finalTalk,
  ends,
} from './story.js'
import { sin, cos, hypot, PI, atan2, clamp, min, max, abs } from './geo.js'
import { icon, avatar, decorate } from './icons.js'
import { audioStart, toggleSound, fx, breeze, soundOn } from './sound.js'

const $ = (id) => document.getElementById(id)
const saveKey = 'windIsle.save.v1'
const blank = () => ({
  hero: 0,
  party: [0],
  started: false,
  opened: false,
  visited: [0],
  picked: [],
  target: 2,
  won: false,
  ends: [],
  x: 0,
  z: 73,
  yaw: 0,
})
let s = blank(),
  view,
  mode = 'title',
  sub = '',
  chosen = 2,
  story = [],
  done,
  di = 0,
  returnTo = 'title',
  storage = true
try {
  const data = JSON.parse(localStorage.getItem(saveKey) || 'null')
  if (
    data &&
    data.started &&
    data.party?.length &&
    data.visited?.length &&
    Number.isFinite(data.x)
  )
    Object.assign(s, data)
} catch {
  storage = false
}
const b = {
  x: 0,
  y: 0,
  z: 73,
  yaw: 0,
  dir: 0,
  tilt: 0.122,
  zoom: 6.2,
  run: false,
  climbing: false,
  glide: false,
  vy: 0,
  swing: 0,
  dash: 0,
  energy: 100,
  hp: 120,
  immune: 0,
  shield: 0,
  fighting: 0,
  cool: people.map(() => 0),
  time: 0,
  atkCD: 0,
  combo: 0,
}
let timer = 0,
  frame = 0,
  last = 0,
  saveTime = 0,
  stepTime = 0,
  toastTimeout
const keys = new Set(),
  axis = { x: 0, z: 0 }
const dist = (p) => hypot(p.x - b.x, p.z - b.z)
const pages = () => strands.filter((i) => s.party.includes(i)).length
const limit = () => 120 + Math.floor(s.picked.length / 3) * 10
const has = (i) => s.party.includes(i)
function save() {
  if (!s.started) return
  if (!b.fighting && !b.climbing) {
    s.x = b.x
    s.z = b.z
    s.yaw = b.yaw
  }
  try {
    localStorage.setItem(saveKey, JSON.stringify(s))
  } catch {
    storage = false
  }
}
function toast(msg, ttl = 2700) {
  $('toast').textContent = msg
  $('toast').style.opacity = 1
  clearTimeout(toastTimeout)
  toastTimeout = setTimeout(() => ($('toast').style.opacity = 0), ttl)
}
function resetKeys() {
  keys.clear()
  axis.x = axis.z = 0
  $('stick').firstElementChild.style.transform = ''
}
function show(m) {
  closeAtelier()
  mode = m
  resetKeys()
  if (m !== 'world') {
    $('toast').style.opacity = 0
    clearTimeout(toastTimeout)
  }
  const home = m === 'title' || (m === 'panel' && returnTo === 'title')
  $('title').hidden = !home
  $('top').hidden = m !== 'title'
  $('hud').hidden = m !== 'world'
  $('dialog').hidden = m !== 'talk'
  $('panel').hidden = m !== 'panel'
  $('loading').hidden = m !== 'load'
  if (m === 'world') {
    last = performance.now()
    partyBar()
  }
  if (m === 'title') {
    $('start').firstChild.textContent = s.started ? '继续冒险' : '开始冒险'
    $('saveLabel').innerHTML = s.started
      ? '本机存档　·　信页 ' +
        pages() +
        ' / 3　·　风羽 ' +
        s.picked.length +
        ' / 24<button data-act="new">重新开始</button>'
      : ''
  }
}
function warp(x, z, yaw = 0) {
  Object.assign(b, {
    x,
    z,
    y: max(0.03, height(x, z)) + 0.065,
    yaw,
    dir: yaw,
    tilt: 0.122,
    run: false,
    climbing: false,
    glide: false,
    vy: 0,
    swing: 0,
    dash: 0,
    energy: 100,
    hp: limit(),
    immune: 0,
    shield: 0,
    atkCD: 0,
  })
}
async function enter() {
  if (mode !== 'title') return
  show('load')
  try {
    await new Promise((r) => setTimeout(r, 70))
    if (!view) {
      await $('sky').decode()
      drawChart()
      view = createView(s)
      controls()
    }
    warp(s.x, s.z, s.yaw)
    view.tick(0, 0, b)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    view.tick(0, 0, b)
    if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(loop)
    }
    show('world')
    if (!s.started) {
      talk(prologue, () => {
        s.started = true
        save()
        toast(storage ? '靠近小邮差，按 F 或点击交谈' : '当前浏览器无法保存进度', 4300)
      })
    } else toast('欢迎回来，' + people[s.hero].name)
  } catch (e) {
    console.error(e)
    show('title')
    panel(
      '无法进入群岛',
      '<p>3D 场景加载失败。请用支持 WebGL 2 的浏览器打开，确认硬件加速可用，再重新加载。</p>' +
        btn('reload', '重新加载'),
      true,
    )
  }
}
function talk(lines, cb) {
  story = lines
  di = 0
  done = cb
  show('talk')
  line()
}
function line() {
  let [id, txt] = story[di],
    person = people[id]
  $('dialog').innerHTML =
    '<section class="speech">' +
    (person ? avatar(id) : '') +
    '<div><h3>' +
    (person ? person.name + '<small>' + person.role + '</small>' : '风屿回响') +
    '</h3><p>' +
    txt +
    '</p></div></section>'
}
function next() {
  if (mode !== 'talk') return
  fx()
  if (++di < story.length) line()
  else {
    const cb = done
    show('world')
    cb?.()
  }
}
$('dialog').onclick = next
function btn(act, txt, cls = 'primary') {
  return '<button class="' + cls + '" data-act="' + act + '">' + txt + '</button>'
}
function panel(title, html, narrow = false, locked = false) {
  if (mode !== 'panel') returnTo = mode === 'title' ? 'title' : 'world'
  show('panel')
  $('panel').innerHTML =
    '<section class="sheet ' +
    (narrow ? 'narrow' : '') +
    '">' +
    (locked ? '' : btn('close', '×', 'close')) +
    '<h2 class="orn"><i></i>' +
    title +
    '<i></i></h2>' +
    html +
    '</section>'
}
function close() {
  if (mode === 'panel' && sub === 'atelier') {
    team(atelierId)
    return
  }
  if (mode === 'panel' && sub !== 'choice') {
    show(returnTo)
    sub = ''
  }
}
function help() {
  sub = 'help'
  panel(
    '操作指南',
    '<div class="flex"><div class="profile"><h3>自由探索</h3><p><kbd>W A S D</kbd>移动，按住 Shift 奔跑<br><kbd>鼠标拖动</kbd>旋转视角，滚轮缩放<br><kbd>方向键 ← →</kbd>转动镜头<br><kbd>空格</kbd>跳跃，再按展开或收起滑翔翼<br><kbd>F</kbd>交谈、调查、继续对话</p><h3>交战与同行</h3><p><kbd>左键 / K</kbd>挥剑，按住 K 连击<br><kbd>E</kbd>施展当前角色的技能<br><kbd>Q</kbd>冲刺闪避<br><kbd>1 – 6</kbd>切换已加入的角色</p></div><div class="profile"><h3>岛上手册</h3><p><kbd>M</kbd>打开地图，追踪或传送<br><kbd>C</kbd>查看同行者和技能<br><kbd>J</kbd>阅读手记和结局<br><kbd>Esc</kbd>暂停或关闭窗口</p><p>触屏可用左下摇杆移动，拖动空白处转向，点击右侧按钮战斗和跳跃。靠近金色风羽会自动拾取，每三枚增加 10 点生命上限。</p><p>按金色菱形指引寻找同伴。靠近地标即可解锁传送。游戏在本机自动存档，战斗中退出将回到交战前。</p></div></div>',
  )
}
function team(i = s.hero) {
  sub = 'team'
  let h = people[i],
    enabled = has(i) && returnTo !== 'title'
  if (mode !== 'panel') enabled = has(i) && mode !== 'title'
  const hint =
    i === 0 ? '初始角色' : places[i].name + ' · ' + (i === 5 ? '收集六枚风羽' : '完成当地的故事')
  panel(
    '同行者',
    '<div class="flex">' +
      avatar(i, 'heroImg') +
      '<div class="profile"><h3>' +
      h.name +
      '<small>' +
      h.role +
      '</small></h3><p>' +
      h.bio +
      '</p><h3>' +
      h.skill +
      '　<small>✧</small></h3><p>' +
      h.desc +
      '</p>' +
      (i === 0 || i === 2 ? btn('look' + i, '查看 3D 模型', 'secondary look') : '') +
      (enabled && i !== s.hero
        ? btn('select' + i, '切换出战')
        : '<p style="color:#967237">' +
          (has(i) && s.started ? (i === s.hero ? '当前出战' : '已加入队伍') : hint) +
          '</p>') +
      '</div></div><div class="lineup">' +
      people
        .map((a, j) => btn('bio' + j, avatar(j) + a.name, i === j ? 'sel' : 'plain'))
        .join('') +
      '</div>',
  )
}
let atelierId = 0
function atelier(i) {
  atelierId = i
  sub = 'atelier'
  const h = people[i]
  panel(
    h.name,
    '<div class="atelier ' +
      (i === 2 ? 'mint' : '') +
      '"><div class="portraitFrame"></div><div class="atelierTop"><span>' +
      h.role +
      '</span><button class="straight">回到正面</button></div><div class="lens"><button data-lens>面部</button><button data-lens>半身</button><button data-lens>全身</button></div><div class="turnHint">拖动旋转 · 滚轮缩放</div></div><div class="models">' +
      [0, 2]
        .map((j) => btn('look' + j, avatar(j) + people[j].name, j === i ? 'chosen' : ''))
        .join('') +
      '</div>',
  )
  const frame = document.querySelector('.portraitFrame')
  try {
    mountAtelier(frame, i)
  } catch (e) {
    console.error(e)
    frame.textContent = '无法加载模型，请启用 WebGL 2 后重试。'
  }
}
function swap(i) {
  if (!has(i) || i === s.hero) return
  s.hero = i
  b.swing = 0
  view.effect(b.x, b.y + 0.29, b.z, people[i].color, 2.4)
  fx('pick')
  save()
  partyBar()
  toast(people[i].name + '　·　' + people[i].skill, 1350)
}
function partyBar() {
  $('party').innerHTML = people
    .filter((p) => has(p.id))
    .map((p) =>
      btn(
        'switch' + p.id,
        p.name + avatar(p.id) + '<b>' + (p.id + 1) + '</b>',
        p.id === s.hero ? 'active' : '',
      ),
    )
    .join('')
  $('skill').title = people[s.hero].skill + ' E'
}
function pause() {
  sub = 'pause'
  panel(
    '旅途小憩',
    '<p>' +
      places[region()].name +
      '　·　风羽 ' +
      s.picked.length +
      ' / 24<br>' +
      (storage ? '进度自动保存在本机' : '存档不可用，关闭页面会丢失进度') +
      '</p><div class="opts">' +
      btn('close', '继续游戏') +
      btn('help', '操作指南', 'secondary') +
      btn('sound', soundOn() ? '关闭声音' : '开启声音', 'secondary') +
      btn('full', '切换全屏', 'secondary') +
      btn('home', '返回标题', 'secondary') +
      '</div>',
    true,
  )
}
function journal() {
  sub = 'journal'
  panel(
    '旅行手记',
    '<div class="flex"><div class="profile"><h3>第十三个六月七日</h3><p>「别让小邮差叫你哥哥。只要你一答应，明天就永远不会来。」</p><p>寻回信页　' +
      pages() +
      ' / 3　　　风羽　' +
      s.picked.length +
      ' / 24</p>' +
      strands
        .map((i) =>
          btn(
            'read' + i,
            places[i].name + '<small>' + (has(i) ? '重读信页 ›' : '尚未寻回') + '</small>',
            'pick',
          ),
        )
        .join('') +
      '</div><div class="profile"><h3>风中的第七封信</h3><p>' +
      (has(5)
        ? '季衡已将七封回信交给你。'
        : '收集六枚风羽，在守望遗迹找到季衡。每个人都能替别人，留住一点明天。') +
      '</p><h3>已见证的结局</h3>' +
      ends
        .map((e, i) =>
          btn(
            'endlog' + i,
            '其' +
              ['一', '二', '三'][i] +
              '<small>' +
              (s.ends.includes(i) ? e[0] + ' ›' : '未解锁') +
              '</small>',
            'pick',
          ),
        )
        .join('') +
      '</div></div>',
  )
}
function mapPage(i = s.target) {
  chosen = i
  sub = 'map'
  const a = places[i],
    visited = s.visited.includes(i)
  panel(
    '风屿地图',
    '<div class="flex"><canvas id="map" width="680" height="680"></canvas><div class="profile">' +
      places
        .map((p, j) =>
          btn(
            'spot' + j,
            p.name +
              '<small>' +
              (j === s.target
                ? '追踪中'
                : s.visited.includes(j)
                  ? '可传送'
                  : Math.round(dist(p)) + ' m') +
              '</small>',
            'pick' + (j === i ? ' sel' : ''),
          ),
        )
        .join('') +
      '<p>' +
      a.hint +
      '　·　' +
      Math.round(dist(a)) +
      ' m</p><div class="opts">' +
      btn('track', '追踪此地') +
      (visited ? btn('warp', '传送到这里', 'secondary') : '') +
      '</div></div></div>',
  )
  renderMap($('map'), s, b, false, i)
  $('map').onclick = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = (((e.clientX - r.x) / r.width - 0.5) * 680) / 3,
      z = (((e.clientY - r.y) / r.height - 0.5) * 680) / 3
    let hit = places.findIndex((p) => hypot(p.x - x, p.z - z) < 12)
    if (hit >= 0) mapPage(hit)
  }
}
function region() {
  return places.reduce((i, p, j) => (dist(p) < dist(places[i]) ? j : i), 0)
}
function autoTarget() {
  s.target = !s.opened
    ? 2
    : (strands.filter((i) => !has(i)).sort((i, j) => dist(places[i]) - dist(places[j]))[0] ?? 6)
}
function recruit(i) {
  if (!has(i)) s.party.push(i)
  if (i === 2) s.opened = true
  b.hp = limit()
  partyBar()
  autoTarget()
  save()
  fx('pick')
  toast(people[i].name + ' 加入队伍　·　按 ' + (i + 1) + ' 切换出战', 3400)
}
function nearest() {
  if (b.fighting) return -1
  return places.findIndex(
    (p, i) => i > 0 && !has(i) && dist(p) < 3.89 && abs(b.y - height(p.x, p.z)) < 3.7,
  )
}
function interact() {
  let i = nearest()
  if (i === -1) return
  if (i === 2) {
    talk(intro, () => recruit(2))
    return
  }
  if (i === 5) {
    if (s.picked.length < 6)
      talk([
        [5, '誓言可比海风重得多。替我找回六枚金色风羽，我就把最后一封信交给你。'],
        [-1, '已找到 ' + s.picked.length + ' / 6 枚风羽。地图上的小金点标记着它们的位置。'],
      ])
    else talk(guard, () => recruit(5))
    return
  }
  if (!s.opened) {
    talk([[-1, '口袋里的信微微发热。先去风车驿站，找送信的小邮差。']], () => {
      s.target = 2
      save()
    })
    return
  }
  if (i === 6 && pages() < 3) {
    talk([[-1, '钟声被墨迹封住了。还要找回 ' + (3 - pages()) + ' 页信纸。']], () => {
      autoTarget()
      save()
    })
    return
  }
  if (i === 6 && s.won) {
    choice()
    return
  }
  talk(before[i], () => battle(i))
}
function choice() {
  sub = 'choice'
  panel(
    '钟声将落',
    '<p>这一次，你决定怎样回答阿栎？</p><div class="opts">' +
      ends
        .map((e, i) =>
          btn(
            'ending' + i,
            i === 2 && !has(5) ? '未解锁 · 寻找季衡的回信' : e[1],
            i === 0 ? 'primary' : 'secondary',
          ),
        )
        .join('') +
      btn('later', '再想一想，继续探索', 'secondary') +
      '</div>',
    true,
    true,
  )
}
function ending(i) {
  if (i === 2 && !has(5)) {
    toast('集齐六枚风羽，在守望遗迹找到季衡')
    return
  }
  sub = ''
  talk(ends[i][2], () => {
    if (!s.ends.includes(i)) s.ends.push(i)
    save()
    sub = 'end'
    panel(
      '序章 · 终',
      '<h3>' +
        ends[i][0] +
        '</h3><p>已见证 ' +
        s.ends.length +
        ' / 3 个结局。<br>回到天钟台可以重新选择。</p><div class="opts">' +
        btn('close', '继续探索') +
        btn('journal', '旅行手记', 'secondary') +
        btn('home', '返回标题', 'secondary') +
        '</div>',
      true,
    )
  })
}
function syncSound() {
  const el = document.querySelector('#top [data-act=sound]')
  el.innerHTML = icon(soundOn() ? 'sound' : 'mute')
  el.title = soundOn() ? '关闭声音' : '开启声音'
}
function stopBattle() {
  view.clear()
  b.fighting = 0
  $('mobLabels').replaceChildren()
}
function goHome() {
  if (b.fighting) {
    stopBattle()
    warp(s.x, s.z, s.yaw)
  }
  save()
  show('title')
  sub = ''
  breeze(0, false)
}
function runAct(a) {
  let id = Number(a.at(-1))
  if (a.startsWith('bio')) team(id)
  else if (a.startsWith('look')) atelier(id)
  else if (a.startsWith('switch')) swap(id)
  else if (a.startsWith('select')) {
    close()
    swap(id)
  } else if (a.startsWith('spot')) mapPage(id)
  else if (a.startsWith('ending')) ending(id)
  else if (a.startsWith('read') && has(id)) talk(after[id], journal)
  else if (a.startsWith('endlog') && s.ends.includes(id)) talk(ends[id][2], journal)
  else
    switch (a) {
      case 'start':
        enter()
        break
      case 'new':
        sub = 'new'
        panel(
          '重新开始',
          '<p>这将清除本机的角色、信页和结局记录。</p><div class="opts">' +
            btn('reset', '确认重新开始') +
            btn('close', '保留存档', 'secondary') +
            '</div>',
          true,
        )
        break
      case 'reset':
        try {
          localStorage.removeItem(saveKey)
        } catch {}
        Object.assign(s, blank())
        b.cool.fill(0)
        show('title')
        enter()
        break
      case 'reload':
        location.reload()
        break
      case 'sound':
        toggleSound()
        syncSound()
        if (mode === 'panel') pause()
        break
      case 'full':
        if (!document.fullscreenEnabled) {
          toast('当前浏览器不支持全屏')
          break
        }
        ;(document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen()
        ).catch(() => toast('浏览器未允许全屏'))
        break
      case 'help':
        help()
        break
      case 'close':
        close()
        break
      case 'team':
        team()
        break
      case 'journal':
        journal()
        break
      case 'map':
        mapPage()
        break
      case 'pause':
        pause()
        break
      case 'home':
        goHome()
        break
      case 'later':
        sub = ''
        close()
        break
      case 'track':
        s.target = chosen
        save()
        close()
        toast('正在追踪 · ' + places[chosen].name)
        break
      case 'warp':
        if (b.fighting) {
          toast('战斗中无法传送')
          break
        }
        if (s.visited.includes(chosen)) {
          const a = places[chosen]
          warp(a.x, a.z + (chosen === 0 ? 0 : 2.8))
          save()
          close()
          fx('wind')
          toast('已抵达 · ' + a.name)
        }
        break
      case 'interact':
        interact()
        break
      case 'jump':
        jump()
        break
      case 'attack':
        attack(false)
        break
      case 'skill':
        attack(true)
        break
      case 'dash':
        dash()
        break
    }
}
document.addEventListener('click', (e) => {
  let el = e.target.closest('[data-act]')
  if (el) {
    audioStart()
    fx()
    el.blur()
    runAct(el.dataset.act)
  } else if (e.target === $('panel')) close()
})
function jump() {
  if (!b.climbing) {
    b.vy = 8.3
    b.climbing = true
    fx('wind')
  } else if (b.energy > 3) {
    b.glide = !b.glide
    if (b.glide) b.vy = max(2.21, b.vy)
    fx('wind')
  }
}
function dash() {
  if (b.dash > 0 || b.energy < 21) return
  b.energy -= 21
  b.dash = 0.25
  b.immune = 0.433
  fx('wind')
}
function battle(i) {
  save()
  b.fighting = i
  b.hp = limit()
  b.cool.fill(0)
  b.immune = 0.9
  const count = i === 6 ? 3 : i === 1 ? 2 : 3,
    center = places[i]
  for (let j = 0; j < count; j++) {
    const big = i === 6 && !j,
      m = view.spawn(big),
      p = m.root.position,
      a = (j - 1) * 2.17
    p.x = center.x + sin(a) * 4.6
    p.z = center.z - cos(a) * 4
    const hp = big ? 388 : i === 6 ? 64 : 80
    const label = document.createElement('div')
    label.className = 'enemy'
    label.innerHTML = (big ? '遗忘之翼' : '墨潮影') + '<div class="rail"><div></div></div>'
    $('mobLabels').append(label)
    Object.assign(m, {
      hp,
      max: hp,
      seed: j,
      delay: 1.08 + j * 0.47,
      flash: 0,
      freeze: 0,
      warning: 0,
      label,
    })
  }
  toast('潮影来袭　·　左键攻击　E 技能　Q 闪避', 2600)
}
function popup(x, y, z, txt, color) {
  const v = view.position(x, y, z)
  if (v.out) return
  const el = document.createElement('div')
  el.className = 'pop'
  el.textContent = txt
  el.style.cssText = 'left:' + v.x + 'px;top:' + v.y + 'px;color:' + color
  $('hud').appendChild(el)
  setTimeout(() => el.remove(), 899)
}
function attack(skill) {
  if (mode !== 'world' || (skill ? b.cool[s.hero] > 0 : b.atkCD > 0)) return
  const id = s.hero,
    p = people[id],
    enemies = view.active
      .filter((m) => m.hp > 0)
      .sort((a, c) => dist(a.root.position) - dist(c.root.position))
  if (enemies.length && dist(enemies[0].root.position) < 12) {
    let w = enemies[0].root.position
    b.dir = atan2(b.x - w.x, b.z - w.z)
  }
  const radius = skill ? [8, 8, 7, 16, 9, 7][id] : 4.4
  let dmg
  if (skill) {
    b.cool[id] = id === 2 ? 11 : 7
    dmg = [63, 91, 37, 61, 42, 53][id]
    if (id === 5) b.shield = 6
    if (id === 2) {
      b.hp = min(limit(), b.hp + 38)
      popup(b.x, b.y + 2, b.z, '+38', '#a5ffc1')
    }
    for (let a of [0, 0.531, 1.18])
      view.effect(b.x, b.y + 0.181 + a, b.z, p.color, radius * (1 - 0.231 * a))
    toast(p.skill, 950)
    fx('power')
  } else {
    b.combo = b.atkCD < -0.81 ? 0 : (b.combo + 1) % 3
    dmg = [19, 22, 31][b.combo]
    b.atkCD = 0.377
    view.effect(b.x, b.y + 0.697, b.z, b.combo === 2 ? '#ffda72' : '#92fff7', 3.26, b.dir)
    fx('swing')
  }
  b.swing = 1
  for (let m of enemies) {
    const w = m.root.position,
      d = dist(w)
    if (d > radius + (m.boss ? 1.25 : 0)) continue
    m.hp -= dmg
    m.flash = 0.221
    popup(w.x, w.y + 1, w.z, dmg, skill ? '#ffdc68' : 'white')
    if (skill && id === 4) m.freeze = 4
    if (!m.boss && d > 0.1) {
      const f = (skill && id === 0 ? 2.6 : 0.36) / d
      w.x += (w.x - b.x) * f
      w.z += (w.z - b.z) * f
    }
    if (m.hp <= 0) {
      m.label.remove()
      m.root.visible = m.blob.visible = false
      view.effect(w.x, w.y, w.z, '#ffb8fe', 2.6)
    }
  }
  if (b.fighting && !view.active.some((m) => m.hp > 0)) {
    const i = b.fighting
    stopBattle()
    b.hp = limit()
    if (i === 6) {
      s.won = true
      save()
      talk(finalTalk, choice)
    } else talk(after[i], () => recruit(i))
  }
}
function foes(dt) {
  let arena = places[b.fighting]
  if (dist(arena) > 31) {
    stopBattle()
    save()
    toast('已离开战斗区域，可返回挑战')
    return
  }
  for (let m of view.active) {
    if (m.hp <= 0) continue
    const p = m.root.position,
      d = dist(p),
      range = m.boss ? 4.6 : 2.56
    m.flash = max(0, m.flash - dt)
    m.freeze = max(0, m.freeze - dt)
    if (m.freeze > 0) continue
    m.delay -= dt
    if (m.warning > 0) {
      m.warning -= dt
      if (m.warning <= 0) {
        const large = m.boss && m.stomp
        view.effect(p.x, p.y - (m.boss ? 3.44 : 1.2), p.z, '#ff5981', large ? 8 : range)
        if (d < (large ? 8 : range) && b.immune <= 0 && b.shield <= 0) {
          const hit = m.boss ? 18 : 8
          b.hp = max(0, b.hp - hit)
          b.immune = 0.57
          fx('hit')
          popup(b.x, b.y + 2, b.z, '−' + hit, '#ffb094')
        }
        m.delay = m.boss ? 1.12 : 1.68
      }
    } else if (d > range * 0.69) {
      const k = (dt * (m.boss ? 2.15 : 2.96)) / d
      p.x += (b.x - p.x) * k
      p.z += (b.z - p.z) * k
    } else if (m.delay <= 0) {
      m.stomp = !m.stomp
      m.warning = m.boss ? 0.86 : 0.67
      view.effect(
        p.x,
        p.y - (m.boss ? 3.45 : 1.22),
        p.z,
        '#ff326f',
        m.boss && m.stomp ? 8 : range,
      )
    }
  }
  if (b.hp <= 0) {
    stopBattle()
    warp(arena.x, arena.z + 3.28)
    save()
    sub = 'fallen'
    panel(
      '潮水退去',
      '<p>风把你送回了战场边缘。生命已恢复，靠近地标就能重新挑战。试试切换阿栎，用春风信笺治疗。</p>' +
        btn('close', '重整旗鼓'),
      true,
    )
  }
}
function collect() {
  feathers.forEach(([x, z], i) => {
    if (
      !s.picked.includes(i) &&
      hypot(x - b.x, z - b.z) < 2.34 &&
      Math.abs(b.y - height(x, z)) < 3.46
    ) {
      s.picked.push(i)
      const k = s.picked.length
      b.hp = min(limit(), b.hp + 12)
      fx('pick')
      view.effect(x, b.y + 0.2, z, '#ffefa0', 1.533)
      toast(
        '风羽　' +
          k +
          ' / 24' +
          (k === 6 ? '　·　去守望遗迹找季衡' : k % 3 === 0 ? '　·　生命上限 +10' : ''),
        1900,
      )
      save()
    }
  })
  places.forEach((a, i) => {
    if (!s.visited.includes(i) && dist(a) < 7.4) {
      s.visited.push(i)
      save()
      toast('解锁传送点　·　' + a.name, 1900)
    }
  })
}
function update(dt) {
  b.time += dt
  timer += dt
  saveTime += dt
  stepTime += dt
  b.dash = max(0, b.dash - dt)
  b.immune -= dt
  b.shield -= dt
  b.atkCD -= dt
  b.swing = max(0, b.swing - 3.046 * dt)
  for (let i = 0; i < 6; i++) b.cool[i] = max(0, b.cool[i] - dt)
  const k = (code) => (keys.has(code) ? 1 : 0)
  if (k('KeyK')) attack(false)
  if (mode !== 'world') return
  b.yaw += dt * 2.46 * (k('ArrowLeft') - k('ArrowRight'))
  b.tilt = clamp(b.tilt + dt * (k('ArrowDown') - k('ArrowUp')), -0.24, 1.111)
  let forward = k('KeyW') - k('KeyS') - axis.z,
    side = k('KeyD') - k('KeyA') + axis.x
  let dx = side * cos(b.yaw) - forward * sin(b.yaw),
    dz = -side * sin(b.yaw) - forward * cos(b.yaw)
  let len = hypot(dx, dz)
  b.run = len > 0.15
  if (b.run && b.dash <= 0 && b.swing < 0.68) {
    let target = atan2(-dx, -dz)
    b.dir += atan2(sin(target - b.dir), cos(target - b.dir)) * min(1, dt * 18)
  }
  const sprint = (k('ShiftLeft') || k('ShiftRight')) && b.run && b.energy > 1 && !b.glide
  if (sprint || b.glide) b.energy = max(0, b.energy - dt * (b.glide ? 8 : 11))
  else if (!b.climbing && b.dash <= 0) b.energy = min(100, b.energy + 16 * dt)
  if (b.energy === 0) b.glide = false
  if (b.dash > 0 || (b.glide && !b.run)) {
    dx = -sin(b.dir)
    dz = -cos(b.dir)
    len = 1
  }
  if (len > 0.15) {
    let spd = ((b.dash > 0 ? 19 : b.glide ? 9.7 : sprint ? 10 : 6.49) * dt) / len
    let x = b.x + dx * spd,
      z = b.z + dz * spd
    for (let a of view.barriers) {
      const r = hypot(x - a.x, z - a.z)
      if (r < a.r + 0.173 && r > 0.0001) {
        const f = (a.r + 0.173) / r
        x = a.x + (x - a.x) * f
        z = a.z + (z - a.z) * f
      }
    }
    if (height(x, z) > -0.62) {
      b.x = x
      b.z = z
    } else if (timer > 1.81) {
      toast('前方是深水，沿海岸继续探索吧', 1490)
      timer = 0
    }
    if (!b.climbing && stepTime > 0.294) {
      fx('step')
      stepTime = 0
    }
  }
  const ground = max(0.02, height(b.x, b.z)) + (hypot(b.x, b.z + 24) < 4.95 ? 0.212 : 0.051)
  if (b.climbing) {
    b.vy -= dt * 21
    if (b.glide) b.vy = max(-1.788, b.vy)
    b.y += dt * b.vy
    if (b.y <= ground) {
      b.climbing = b.glide = false
      b.y = ground
      b.vy = 0
    }
  } else b.y = ground
  if (b.fighting) foes(dt)
  else if (saveTime > 2.68) {
    save()
    saveTime = 0
  }
  collect()
  breeze(b.time, b.glide || b.dash > 0)
}
let miniTime = 0
function hud(dt) {
  const target = places[s.target],
    d = dist(target),
    near = nearest()
  $('action').hidden = near === -1
  if (near !== -1)
    $('action').innerHTML =
      '<i>F</i>' + (near === 6 ? '调查天钟' : '和' + people[near].name + '交谈')
  $('name').textContent =
    people[s.hero].name + (b.shield > 0 ? '　护盾 ' + Math.ceil(b.shield) + 's' : '')
  $('health').textContent = b.hp + ' / ' + limit()
  $('hp').style.width = (b.hp / limit()) * 100 + '%'
  $('stam').style.width = b.energy + '%'
  $('hp').style.background = b.hp < 36 ? '#ff806c' : b.shield > 0 ? '#82dbff' : '#8affb2'
  const cd = b.cool[s.hero]
  $('skill').classList.toggle('wait', cd > 0)
  $('skill').querySelector('span').textContent = cd > 0 ? Math.ceil(cd) : ''
  miniTime -= dt
  if (miniTime <= 0) {
    miniTime = 0.095
    renderMap($('mini'), s, b, true)
    $('area').textContent = places[region()].name
    const q = b.fighting
      ? '击退墨潮影　' + view.active.filter((m) => m.hp > 0).length + ' 只'
      : !s.opened
        ? '寻找送信的孩子'
        : pages() < 3
          ? '失散的信页　' + pages() + ' / 3'
          : s.won
            ? '天钟下的约定'
            : '最后的钟声'
    $('goal').innerHTML =
      q +
      '<small>' +
      (b.fighting
        ? '靠近挥剑 · 留意红色预警'
        : target.name + '　' + Math.round(d) + ' m　·　风羽 ' + s.picked.length) +
      '</small>'
  }
  $('tag').hidden = !!b.fighting || d < 3.9
  if (!$('tag').hidden) {
    const v = view.position(target.x, height(target.x, target.z) + 3.65, target.z)
    const a = atan2(b.x - target.x, b.z - target.z) - b.yaw
    if (v.out || v.x < 38 || v.x > innerWidth - 38) {
      v.x = sin(a) > 0 ? 62 : innerWidth - 94
      v.y = innerHeight * 0.5
    }
    if (abs(v.x - innerWidth / 2) < innerHeight * 0.15 && v.y > innerHeight * 0.31)
      v.y = innerHeight * 0.305
    $('tag').textContent = target.name + ' ' + Math.round(d) + 'm'
    $('tag').style.left = clamp(v.x, 57, innerWidth - 92) + 'px'
    $('tag').style.top = clamp(v.y, innerHeight * 0.218, innerHeight * 0.78) + 'px'
  }
  for (let m of view.active) {
    if (m.hp <= 0) continue
    let p = m.root.position,
      v = view.position(p.x, p.y + (m.boss ? 3.06 : 1.28), p.z)
    m.label.hidden = v.out
    m.label.style.left = clamp(v.x, 48, innerWidth - 50) + 'px'
    m.label.style.top =
      clamp(v.y, v.x < innerWidth * 0.31 ? innerHeight * 0.253 : 44, innerHeight - 56) + 'px'
    m.label.style.color = m.freeze > 0 ? '#bdfbff' : m.warning > 0 ? '#ff7272' : 'white'
    m.label.querySelector('.rail div').style.width = (m.hp / m.max) * 100 + '%'
  }
}
function loop(now) {
  frame = requestAnimationFrame(loop)
  let dt = clamp((now - last) / 1000, 0.001, 0.085)
  last = now
  if (mode === 'world') {
    update(dt)
    view.tick(b.time, dt, b)
    if (mode === 'world') hud(dt)
  } else if (mode === 'talk') {
    b.time += dt
    b.swing = 0
    b.run = false
    view.tick(b.time, dt, b)
  }
}
function controls() {
  const cv = view.canvas
  let ptr = null
  cv.onpointerdown = (e) => {
    if (mode !== 'world') return
    audioStart()
    ptr = { x: e.clientX, y: e.clientY, total: 0, id: e.pointerId }
    cv.setPointerCapture(e.pointerId)
  }
  cv.onpointermove = (e) => {
    if (!ptr || ptr.id !== e.pointerId || mode !== 'world') return
    let dx = e.clientX - ptr.x,
      dy = e.clientY - ptr.y
    ptr.x = e.clientX
    ptr.y = e.clientY
    ptr.total += hypot(dx, dy)
    b.yaw -= dx * 0.0055
    b.tilt = clamp(b.tilt + dy * 0.0041, -0.24, 1.111)
  }
  cv.onpointerup = (e) => {
    if (!ptr || ptr.id !== e.pointerId) return
    if (ptr.total < 7 && mode === 'world' && e.button === 0) attack(false)
    ptr = null
  }
  cv.onpointercancel = () => (ptr = null)
  cv.oncontextmenu = (e) => e.preventDefault()
  cv.onwheel = (e) => {
    if (mode === 'world') b.zoom = clamp(b.zoom + e.deltaY * 0.005, 3.25, 11)
  }
  const stick = $('stick')
  function joystick(e) {
    let r = stick.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      z = e.clientY - r.top - r.height / 2,
      n = max(hypot(x, z), r.width * 0.31)
    axis.x = x / n
    axis.z = z / n
    stick.firstElementChild.style.transform =
      'translate(' + axis.x * 70 + '%,' + axis.z * 70 + '%)'
  }
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId)
    joystick(e)
  }
  stick.onpointermove = (e) => {
    if (stick.hasPointerCapture(e.pointerId)) joystick(e)
  }
  stick.onpointerup = stick.onpointercancel = () => {
    axis.x = axis.z = 0
    stick.firstElementChild.style.transform = ''
  }
}
window.addEventListener('keydown', (e) => {
  const c = e.code
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
  if (e.target.tagName === 'BUTTON' && (c === 'Enter' || c === 'Space')) return
  if (
    ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c) &&
    c !== 'Tab'
  )
    e.preventDefault()
  if (mode === 'talk') {
    if (['Enter', 'KeyF', 'Space'].includes(c)) next()
    return
  }
  if (mode === 'panel') {
    if (
      c === 'Escape' ||
      (c === 'KeyM' && sub === 'map') ||
      (c === 'KeyC' && sub === 'team') ||
      (c === 'KeyJ' && sub === 'journal')
    )
      close()
    return
  }
  if (mode === 'title') {
    if (c === 'Enter') {
      audioStart()
      enter()
    }
    return
  }
  if (mode !== 'world') return
  if (c.startsWith('Digit')) {
    swap(Number(c.at(-1)) - 1)
    return
  }
  const a = {
    KeyE: 'skill',
    KeyF: 'interact',
    KeyQ: 'dash',
    Space: 'jump',
    KeyC: 'team',
    KeyJ: 'journal',
    KeyM: 'map',
    Escape: 'pause',
  }[c]
  if (a) runAct(a)
  else keys.add(c)
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', resetKeys)
window.addEventListener('pagehide', save)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'world') {
    save()
    pause()
  }
})
decorate()
syncSound()
show('title')
