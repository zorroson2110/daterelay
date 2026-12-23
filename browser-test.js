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
  await page.setViewportSize({width:375,height:820})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
  await page.fill('#day','')
  assert.ok(await page.isHidden('#results'))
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

  const dateInputOptions = {zones:['UTC','America/Los_Angeles'],dates:['2024-03-01']}
  const dateFromLocalGetters = await checkPages(browser, {
    save,
    load: async (p,stored) => {
      await save(p,stored)
      return p.locator('input').evaluate(input => {
        const date = input.valueAsDate
        const month = String(date.getMonth() + 1).padStart(2,'0')
        const day = String(date.getDate()).padStart(2,'0')
        return date.getFullYear() + '-' + month + '-' + day
      })
    }
  }, dateInputOptions)
  const actualIn = zone => dateFromLocalGetters.rows.filter(row=>row.to === zone).map(row=>row.actual)
  assert.deepEqual(actualIn('UTC'),['2024-03-01','2024-03-01'])
  assert.deepEqual(actualIn('America/Los_Angeles'),['2024-02-29','2024-02-29'])
  assert.equal(dateFromLocalGetters.failures,2)

  // Reading input.value directly preserves the calendar day in both zones.
  const dateFromValue = await checkPages(browser, roundTrip, dateInputOptions)
  assert.ok(dateFromValue.ok)
  assert.deepEqual(dateFromValue.rows.map(row=>row.actual),new Array(4).fill('2024-03-01'))
  assert.equal(browser.contexts().length,0)
  console.log(engine+' passed offline lab, download, mobile, Playwright and date-input controls')
} finally { await browser.close() }
