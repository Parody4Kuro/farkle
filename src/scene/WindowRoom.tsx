import { useMemo, useRef, useEffect } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { AdditiveBlending, CanvasTexture, PointLight, SRGBColorSpace, TextureLoader } from 'three'
import type { TavernArt } from './materials'
import type { RollPresentation } from '../presentation/rollPresentation'

/** A matte beyond the playable geometry. Only the first table loads this texture. */
export function WindowRoom({ art, moon, low, presentation }: {
  art: TavernArt; moon: boolean; low: boolean; presentation: RollPresentation
}) {
  const wall = useLoader(TextureLoader, import.meta.env.BASE_URL + 'art/materials/window.jpg', undefined)
  const plate = useMemo(() => {
    const t = wall.clone()
    t.colorSpace = SRGBColorSpace
    t.needsUpdate = true
    return t
  }, [wall])
  const glow = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')!
    const gradient = ctx.createRadialGradient(64,64,0,64,64,64)
    for (const [stop, alpha] of [[0,1],[.09,.55],[.4,.13],[1,0]]) gradient.addColorStop(stop,'rgba(255,255,255,'+alpha+')')
    ctx.fillStyle = gradient
    ctx.fillRect(0,0,128,128)
    return new CanvasTexture(canvas)
  }, [])
  const { wood, copper } = art.colors
  const light = useRef<PointLight>(null)
  useEffect(() => () => { plate.dispose(); glow.dispose() }, [plate, glow])
  useFrame(() => {
    if (!light.current || low || presentation.playback.paused || presentation.actions.preferences.reducedMotion) return
    const t = presentation.playback.now() / 1000
    light.current.intensity = .38 + .022 * Math.sin(9*t) + .014 * Math.sin(17*t)
  })
  return <group>
    <mesh position={[0,.355,-1.68]}>
      <planeGeometry args={[3.32,1.41]} />
      <meshBasicMaterial map={plate} toneMapped={false} fog={false} color={moon ? '#bed5ff' : '#fff9ef'} />
    </mesh>
    {/* Near posts give the backdrop depth as the sightline changes. */}
    {[-1,1].map(side => <group key={side} position={[side*1.67,.38,-1.58]}>
      <mesh material={wood}><boxGeometry args={[.15,2,.19]} /></mesh>
      {[-.37,.43].map(y=><mesh key={y} position={[0,y,0]} material={copper}><boxGeometry args={[.155,.043,.2]}/></mesh>)}
    </group>)}
    <pointLight position={[.42,.32,-.26]} color="#ffab5e" distance={1.35} intensity={.38} ref={light} />
    <pointLight position={[-.78,.64,-.81]} color="#83bbff" intensity={moon ? 1.25 : .96} distance={1.8} />
    {!low && [[.35,.147,-.21,.16],[.405,.097,-.16,.12],[1.35,-.12,-1.49,.8]].map(([x,y,z,s])=>
      <sprite key={x} position={[x,y,z]} scale={[s,s,1]}>
        <spriteMaterial map={glow} color="#ff912e" opacity={.54} blending={AdditiveBlending} transparent depthWrite={false} />
      </sprite>)}
  </group>
}
