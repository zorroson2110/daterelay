import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium, firefox, webkit} from 'playwright'
import {checkPages} from 'daterelay/playwright'
const engine = process.env.ENGINE || 'chromium'
const browser = await ({chromium,firefox,webkit})[engine].launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
  await page.goto(new URL('./index.html',import.meta.url).href)
  assert.equal(await page.innerText('#shift'),'1 day early')
  assert.equal(await page.innerText('#dest'),'Feb 29, 2024')
  assert.equal(await page.locator('#cells button').count(),64)
  await page.click('#control')
  assert.match(await page.innerText('#count'),/^0 of 64/)
  await page.click('#control')
  await page.click('#swap')
  assert.equal(await page.innerText('#shift'),'Same day')
  await page.click('#cells tr:last-child button:first-of-type[aria-label^="Kiritimati → Pago Pago"]')
  assert.equal(await page.innerText('#shift'),'2 days early')
  const pending = page.waitForEvent('download')
  await page.click('#save')
  const data = JSON.parse(await readFile(await (await pending).path(),'utf8'))
  assert.equal(data.length,64)
  assert.equal(data.filter(row=>row.delta).length,29)

  const cells = page.locator('#cells button')
  const next = page.getByRole('button', {name:'Next changed date'})
  assert.equal(await next.count(),1)
  const changed = data.flatMap((row,i)=>row.delta ? [i] : [])
  const [first,second] = changed
  const formatDay = day => new Intl.DateTimeFormat('en-US',{
    timeZone:'UTC',month:'short',day:'numeric',year:'numeric'
  }).format(new Date(day))
  const expectRoute = async i => {
    const row = data[i]
    assert.equal(await cells.nth(i).getAttribute('aria-pressed'),'true')
    assert.equal(await page.inputValue('#from'),row.from)
    assert.equal(await page.inputValue('#to'),row.to)
    assert.equal(await page.innerText('#source'),formatDay(row.date))
    assert.equal(await page.innerText('#dest'),formatDay(row.actual))
    assert.equal(await page.innerText('#stored'),row.stored)
    assert.equal(await page.locator('#shift').getAttribute('data-kind'),'changed')
    assert.equal(await next.evaluate(button=>button === document.activeElement),true)
  }
  assert.equal(data[0].delta,0)
  await cells.first().click()
  await next.focus()
  await page.keyboard.press('Enter')
  await expectRoute(first)
  await cells.nth(changed.at(-1)).click()
  await next.focus()
  await page.keyboard.press('Enter')
  await expectRoute(first)
  await page.keyboard.press('Enter')
  await expectRoute(second)

  const afterJump = page.waitForEvent('download')
  await page.click('#save')
  assert.deepEqual(JSON.parse(await readFile(await (await afterJump).path(),'utf8')),data)
  await page.click('#control')
  assert.equal(await next.isDisabled(),true)
  assert.equal(await cells.count(),64)
  await page.click('#control')
  assert.equal(await next.isEnabled(),true)

  await page.setViewportSize({width:375,height:820})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
  await page.fill('#day','')
  assert.ok(await page.isHidden('#results'))
  assert.equal(await page.locator('#next-change').isDisabled(),true)
  await page.fill('#day','2025-11-02')
  await page.selectOption('#mode','utc')
  assert.equal(await page.innerText('#shift'),'1 day early')
  assert.deepEqual(errors,[])
  await page.close()

  const options = {zones:['Asia/Ho_Chi_Minh','America/Los_Angeles'],dates:['2024-03-01']}
  const save = async (p,day) => {
    await p.setContent('<input type="date">')
    await p.fill('input',day)
    return p.inputValue('input')
  }
  const roundTrip = {save, load:save}
  const good = await checkPages(browser, roundTrip, options)
  assert.ok(good.ok)
  const broken = await checkPages(browser, {
    save, load:(p,stored)=>p.evaluate(s=>new Date(s).getDate() === 29 ? '2024-02-29' : s,stored)
  }, options)
  assert.equal(broken.failures,2)
  assert.equal(browser.contexts().length,0)
  console.log(engine+' passed offline lab, download, mobile and Playwright controls')
} finally { await browser.close() }
