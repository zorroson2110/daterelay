const $ = id => document.getElementById(id)
const cities = ['Pago Pago','Los Angeles','New York','UTC','Berlin','Kathmandu','Ho Chi Minh City','Kiritimati']
const short = ['PPG','LA','NYC','UTC','BER','KTM','HCM','KIR']
const format = new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
const display = day => format.format(new Date(day))
let rows = []
function node(tag,text) {
  const element = document.createElement(tag)
  element.textContent = text
  return element
}
function shift(delta) {
  return !delta ? 'Same day' : Math.abs(delta) + (Math.abs(delta) === 1 ? ' day ' : ' days ') +
    (delta < 0 ? 'early' : 'late')
}

const gridButtons = []
function selectRoute(from,to) {
  $('from').value = from
  $('to').value = to
  show()
}

function makeGrid() {
  const header = document.createElement('tr')
  header.append(node('th','Saved ↓'))
  for (let i=0; i<zones.length; i++) {
    const head = node('th',short[i])
    head.title = cities[i]
    head.scope = 'col'
    header.append(head)
    for (const id of ['from','to']) $(id).add(new Option(cities[i],zones[i]))
  }
  $('heads').append(header)
  zones.forEach((from,i) => {
    const tr = document.createElement('tr')
    const label = node('th',cities[i])
    label.scope = 'row'
    tr.append(label)
    zones.forEach((to,j) => {
      const td = document.createElement('td')
      const button = document.createElement('button')
      button.onclick = () => selectRoute(from,to)
      gridButtons.push(button)
      td.append(button)
      tr.append(td)
    })
    $('cells').append(tr)
  })
}

function show() {
  if (!rows.length) return
  const from = $('from').value, to = $('to').value
  const item = rows.find(r => r.from === from && r.to === to)
  gridButtons.forEach((button,i) => {
    const r = rows[i]
    button.setAttribute('aria-pressed',String(r === item))
    button.closest('tr').classList.toggle('selected',r.from === from)
  })
  $('source').textContent = display(item.date)
  $('dest').textContent = display(item.actual)
  $('sourceCity').textContent = cities[zones.indexOf(from)]
  $('destCity').textContent = cities[zones.indexOf(to)]
  $('stored').textContent = item.stored
  $('shift').textContent = shift(item.delta)
  $('shift').dataset.kind = item.delta === 0 ? 'ok' : 'changed'
  $('explain').textContent = {
    instant:'The app saves midnight in the first city. That instant can fall on a different calendar day in the second city.',
    utc:'JavaScript parses a bare ISO date at midnight UTC. Local date getters can then return the previous day.',
    plain:'The app keeps the calendar date as text. No time zone conversion takes place.'
  }[$('mode').value]
  const flag = {instant:'--demo',utc:'./utc.mjs',plain:'./plain.mjs'}[$('mode').value]
  $('command').textContent = 'node cli.js ' + flag + ' --dates ' + item.date + ' --zones ' +
    [...new Set([from,to])].join(',')
}

function render() {
  try { rows = simulate($('day').value,$('mode').value) }
  catch (e) {
    rows = []
    $('alert').textContent = e.message
    $('results').hidden = true
    $('next-change').disabled = true
    return
  }
  $('alert').textContent = ''
  $('results').hidden = false
  $('control').textContent = $('mode').value === 'plain' ? 'Try local midnight' : 'Try date only'
  const count = rows.filter(r => r.delta !== 0).length
  $('next-change').disabled = count === 0
  $('count').textContent = count + ' of ' + rows.length + ' routes change the date'
  rows.forEach((r,i) => {
    const button = gridButtons[i]
    button.textContent = r.delta < 0 ? '−'+Math.abs(r.delta) : r.delta > 0 ? '+'+r.delta : '0'
    button.className = r.delta < 0 ? 'early' : r.delta > 0 ? 'late' : 'same'
    button.title = cities[zones.indexOf(r.from)]+' → '+cities[zones.indexOf(r.to)]+', '+shift(r.delta)+', '+r.actual
    button.setAttribute('aria-label',button.title)
  })
  show()
}

makeGrid()
$('from').value = 'Asia/Ho_Chi_Minh'
$('to').value = 'America/Los_Angeles'
$('day').oninput = $('mode').onchange = render
$('from').onchange = $('to').onchange = show
$('swap').onclick = () => {
  const start = $('from').value
  $('from').value = $('to').value
  $('to').value = start
  show()
}
$('control').onclick = () => {
  $('mode').value = $('mode').value === 'plain' ? 'instant' : 'plain'
  render()
}
$('next-change').onclick = () => {
  const from = $('from').value, to = $('to').value
  const start = rows.findIndex(r => r.from === from && r.to === to)
  for (let offset=1; offset<=rows.length; offset++) {
    const r = rows[(start + offset) % rows.length]
    if (r.delta !== 0) {
      selectRoute(r.from,r.to)
      return
    }
  }
}
$('save').onclick = () => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)+'\n'],{type:'application/json'}))
  link.download = 'daterelay-'+$('day').value+'.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),2000)
}
render()
