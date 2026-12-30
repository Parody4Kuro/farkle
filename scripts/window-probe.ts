import { chromium, _electron, expect } from '@playwright/test'
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { openedNight, savedNight } from '../e2e/helpers/adventureFixtures'
import { adventureReducer } from '../src/game/adventure'
import { ADVENTURE_KEY, COMFORT_KEY, DEFAULT_COMFORT } from '../src/storage/adventureStorage'
import { beginFrameProbe, readFrameProbe } from '../e2e/helpers/frameProbe'

import { calculateBestScore } from '../src/game/scoring'
import type { DiceValue } from '../src/game/types'

const dest = process.argv[2] || 'artifacts/window'
mkdirSync(dest,{recursive:true})
const viewport={width:1920,height:1080}
for(const platform of (process.argv[3] ? [process.argv[3]] : ['chrome','mac'])){
  const results=[]
  for(let i=0;i<3;i++){
    const dir=mkdtempSync(resolve(tmpdir(),'tavern-window-'))
    const env={...process.env,TAVERN_BONES_DATA_DIR:dir}
    delete env['ELECTRON_RUN_AS_NODE']
    const app=platform==='mac'?await _electron.launch({executablePath:resolve('release/mac-arm64/Tavern Bones.app/Contents/MacOS/Tavern Bones'),env}):null
    const browser=app?null:await chromium.launch({channel:'chrome'})
    try{
      const page=app?await app.firstWindow():await browser!.newPage({viewport})
      if(app){
        await app.evaluate(({app,BrowserWindow})=>{app.focus({steal:true});const w=BrowserWindow.getAllWindows()[0];w.setContentSize(1920,1080);w.show();w.focus();w.webContents.focus()})
        const session=await page.context().newCDPSession(page)
        await session.send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:false})
      }else await page.goto(process.env.WINDOW_URL ?? 'http://localhost:4173')
      const run=savedNight(adventureReducer(openedNight(57,'window-probe'),{type:'SIT'}))
      for(let n=0;n<(i===2 && !process.env.COLD_ONLY ? 11 : 1);n++){
        if(!n) await page.addInitScript(({key,run,prefs,comfort})=>{
          localStorage.setItem(key,JSON.stringify(run))
          localStorage.setItem(prefs,JSON.stringify(comfort))
        },{key:ADVENTURE_KEY,run,prefs:COMFORT_KEY,comfort:{...DEFAULT_COMFORT,dialogue:false}})
        await page.reload()
        await page.getByRole('button',{name:/^继续这一夜/}).click()
        await page.getByRole('button',{name:'继续',exact:true}).click()
        await expect(page.locator('.tavern-scene canvas')).toBeVisible()
        if(n) await page.waitForTimeout(1200)
        await page.evaluate("globalThis.__name = (fn) => fn")
        await beginFrameProbe(page)
        const start=Date.now()
        await page.getByRole('button',{name:'掷骰子',exact:true}).click()
        await expect(page.locator('button[data-die-id]')).toHaveCount(6,{timeout:12000})
        const sample={cold:!n,rollMs:Date.now()-start,...await readFrameProbe(page),canvas:await page.locator('canvas').evaluate(c=>[c.width,c.height])}
        results.push(sample)
        console.log(platform,sample.rollMs,sample.p95Ms,sample.maxMs)
        writeFileSync(resolve(dest,platform+'.json'),JSON.stringify(results,null,2)+'\n')
        if(n===10) await followTable(page,platform)
      }
    }finally{
      await browser?.close()
      await app?.close()
      rmSync(dir,{recursive:true,force:true})
    }
  }
}
// Observe ten subsequent human and AI throws in the same table, without reloading.
async function followTable(page: import('@playwright/test').Page, platform: string) {
  await page.evaluate(() => {
    const runs:number[][]=[]
    let prev=0
    function frame(now:number){
      if(document.querySelector('[data-presentation-active="roll"]')){
        if(prev) runs[runs.length-1].push(now-prev)
        else runs.push([])
        prev=now
      }else{
        prev=0
        if(runs.length===10){
          const summary=runs.map(frames=>{
            const sorted=frames.sort((a,b)=>a-b)
            return {samples:frames.length,medianMs:sorted[Math.floor(frames.length*.5)],p95Ms:sorted[Math.floor(frames.length*.95)],
              maxMs:sorted.at(-1),over100Ms:frames.filter(x=>x>100).length}
          })
          document.body.dataset.series=JSON.stringify(summary)
          return
        }
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  const deadline=Date.now()+120000
  while(Date.now()<deadline){
    const output=await page.locator('body').getAttribute('data-series')
    if(output){
      writeFileSync(resolve(dest,platform+'-continuous.json'),JSON.stringify(JSON.parse(output),null,2)+'\n')
      return
    }
    const roll=page.getByRole('button',{name:'掷骰子',exact:true})
    const dice=page.locator('button[data-die-id]')
    if(await roll.isVisible() && await roll.isEnabled()) await roll.click()
    else if(await dice.count()){
      const values=await dice.evaluateAll(els=>els.map(e=>Number(e.getAttribute('aria-label')!.match(/点数 (\d)/)![1]))) as DiceValue[]
      const best=calculateBestScore(values)
      for(const i of values.keys()) if(!best.unusedIndices.includes(i)) await dice.nth(i).click()
      await page.getByRole('button',{name:'保存分数',exact:true}).click()
    }
    await page.waitForTimeout(130)
  }
  throw new Error('Did not observe ten subsequent rolls')
}
