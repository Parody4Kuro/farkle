import { expect, test } from '@playwright/test'
import { pendingNight, savedNight } from './helpers/adventureFixtures'
import { ADVENTURE_KEY, COMFORT_KEY, DEFAULT_COMFORT } from '../src/storage/adventureStorage'

for (const quality of ['high','low'] as const) {
  test('window seat retains a seven-die selection after looking up on ' + quality, async ({page}) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const errors:string[]=[]
    page.on('pageerror', e=>errors.push(e.message))
    await page.addInitScript(({save,key,prefs,comfort}) => {
      localStorage.setItem(key,JSON.stringify(save))
      localStorage.setItem(prefs,JSON.stringify(comfort))
    },{save:savedNight(pendingNight(7)),key:ADVENTURE_KEY,prefs:COMFORT_KEY,comfort:{...DEFAULT_COMFORT,quality,dialogue:false}})
    await page.goto('/')
    const button=(name:string)=>page.getByRole('button',{name,exact:true})
    await page.getByRole('button',{name:/^继续这一夜/}).click()
    await button('继续').click()
    const dice=page.locator('button[data-die-id]')
    await expect(dice).toHaveCount(7)
    await dice.first().click()
    const value=await page.locator('.compact-ledger strong').first().innerText()
    await button('看向对手').click()
    await expect(dice).toHaveCount(0)
    await page.waitForTimeout(1350)
    await page.screenshot({path:'artifacts/window/'+quality+'-portrait.png'})
    await button('俯身看骰').click()
    await expect(dice.first()).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('.compact-ledger strong').first()).toHaveText(value)
    await dice.nth(1).click()
    await expect(dice.nth(1)).toHaveAttribute('aria-pressed','true')
    await page.screenshot({path:'artifacts/window/'+quality+'-dice.png'})
    expect(errors).toEqual([])
  })
}

test('window portrait, grip and bank in fast playback', async ({ browser }, info) => {
  const viewport = {width:1920,height:1080}
  const context = await browser.newContext({viewport,recordVideo:{dir:info.outputPath('fast'),size:viewport}})
  const page=await context.newPage()
  const { openedNight } = await import('./helpers/adventureFixtures')
  const { adventureReducer } = await import('../src/game/adventure')
  const save=savedNight(adventureReducer(openedNight(57,'realism-demo-0'),{type:'SIT'}))
  await page.addInitScript(({save,key,prefs,comfort})=>{
    localStorage.setItem(key,JSON.stringify(save))
    localStorage.setItem(prefs,JSON.stringify(comfort))
  },{save,key:ADVENTURE_KEY,prefs:COMFORT_KEY,comfort:{...DEFAULT_COMFORT,fast:true,dialogue:false}})
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await page.goto('/')
  await page.getByRole('button',{name:/^继续这一夜/}).click()
  await button('继续').click()
  await button('看向对手').click()
  await page.waitForTimeout(1800)
  await button('俯身看骰').click()
  await button('掷骰子').click()
  const dice=page.locator('button[data-die-id]')
  await expect(dice).toHaveCount(6)
  await dice.first().click()
  await button('锁定并继续掷骰').click()
  await expect(dice).toHaveCount(5)
  const { calculateBestScore } = await import('../src/game/scoring')
  const values=await dice.evaluateAll(els=>els.map(e=>Number(e.getAttribute('aria-label')!.match(/点数 (\d)/)![1]))) as (1|2|3|4|5|6)[]
  const best=calculateBestScore(values)
  for(const i of values.keys()) if(!best.unusedIndices.includes(i)) await dice.nth(i).click()
  await button('保存分数').click()
  await expect(button('掷骰子')).toBeEnabled({timeout:16000})
  const video=page.video()!
  await context.close()
  await video.saveAs('artifacts/window/fast.webm')
})
