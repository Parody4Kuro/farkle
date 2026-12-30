// Isolated model review. No production routes or camera presets are changed.
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({channel:'chrome'})
try {
  const page = await browser.newPage({viewport:{width:1440,height:600}})
  await page.route('http://localhost/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({contentType:'text/html', body:
      '<style>body{margin:0;display:flex}</style><script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'})
    if (path === '/mara.glb') return route.fulfill({path: resolve('public/art/characters/mara.glb')})
    if (/^\/(build|examples)\/[\w./-]+\.js$/.test(path)) return route.fulfill({
      path: resolve('node_modules/three' + path), contentType:'text/javascript'})
    return route.abort()
  })
  await page.goto('http://localhost/')
  const stats = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const model = await new GLTFLoader().loadAsync('/mara.glb')
    const world = new T.Scene()
    world.add(model.scene, new T.HemisphereLight(0xffeedd,0x8b7265,1.2))
    for(const [x,y,z,c] of [[1,1,1,0xffd6ae],[-1,.6,-.3,0x93bdff]]) {
      const light=new T.DirectionalLight(c,1.65)
      light.position.set(x,y,z)
      world.add(light)
    }
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(480,600)
    renderer.setClearColor(0x24211f)
    renderer.toneMapping=T.ACESFilmicToneMapping
    const camera=new T.PerspectiveCamera(29,.8,.01,10)
    const head=model.scene.getObjectByName('head').getWorldPosition(new T.Vector3())
    const mixer=new T.AnimationMixer(model.scene)
    mixer.clipAction(model.animations.find(a=>a.name==='idle')).play()
    mixer.setTime(.2)
    let blinkTargets=0
    for(const angle of [0,1.06,0]) {
      if(document.body.children.length===2) model.scene.traverse(o=>{
        if(o.morphTargetDictionary?.blink!==undefined){
          o.morphTargetInfluences[o.morphTargetDictionary.blink]=1
          blinkTargets++
        }
      })
      camera.position.set(.71*Math.sin(angle),head.y+.04,head.z+.71*Math.cos(angle))
      camera.lookAt(0,head.y+.01,head.z)
      renderer.render(world,camera)
      const img=document.createElement('img')
      img.src=renderer.domElement.toDataURL()
      document.body.append(img)
      await img.decode()
    }
    renderer.dispose()
    return {blinkTargets, clips:model.animations.map(a=>a.name)}
  })
  if (!stats.blinkTargets || stats.clips.length!==9) throw new Error(JSON.stringify(stats))
  mkdirSync('artifacts/window',{recursive:true})
  await page.screenshot({path:'artifacts/window/model-review.png'})
  console.log(stats)
} finally { await browser.close() }
