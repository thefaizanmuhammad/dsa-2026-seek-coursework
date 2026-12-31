import { useLayoutEffect, useRef, type PointerEvent } from 'react'

export const reducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
)
const precisePointer = window.matchMedia('(hover: hover) and (pointer: fine)')

export function moveLandscape(event: PointerEvent<HTMLElement>) {
  const layer = event.currentTarget.querySelector<HTMLElement>('.landscape')
  if (!layer) return
  if (
    event.type === 'pointerleave' ||
    event.pointerType === 'touch' ||
    reducedMotion.matches ||
    !precisePointer.matches
  ) {
    layer.style.removeProperty('--drift')
    return
  }
  const box = event.currentTarget.getBoundingClientRect()
  const x = (0.5 - (event.clientX - box.left) / box.width) * 10
  const y = (0.5 - (event.clientY - box.top) / box.height) * 5
  layer.style.setProperty(
    '--drift',
    'translate3d(' + x + 'px,' + y + 'px,0) scale(1.016)',
  )
}

export function useNavIndicator(page: string) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const nav = ref.current!
    const active = nav.querySelector<HTMLElement>('[aria-current]')!
    function place() {
      nav.style.setProperty('--tab-x', active.offsetLeft + 'px')
      nav.style.setProperty('--tab-width', active.offsetWidth + 'px')
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(nav)
    for (const item of nav.children) observer.observe(item)
    return () => observer.disconnect()
  }, [page])
  return ref
}
