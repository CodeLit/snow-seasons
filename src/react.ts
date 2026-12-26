'use client'
import { useEffect, useRef, useState } from 'react'
import { createSeasonFx, type SeasonFx as Controller, type SeasonFxOptions } from './controller.js'

/**
 * Starts the effect when the component mounts and stops it when it unmounts; nothing runs on the server.
 * Returns the controller once mounted (`null` before), for `setIntensity`, `setMuted` and the rest.
 * Look options apply live; `intensity` and `muted` follow the value you pass, `onChange` reports the user's own changes.
 */
export const useSeasonFx = (options: SeasonFxOptions = {}): Controller | null => {
  const [fx, setFx] = useState<Controller | null>(null)
  const latest = useRef(options)
  latest.current = options

  useEffect(() => {
    const created = createSeasonFx({ ...latest.current, onChange: (state) => latest.current.onChange?.(state) })
    setFx(created)
    return () => {
      created.destroy()
      setFx(null)
    }
  }, [])

  // Fixed at creation: the storage key, the callback, the clock and the engine loader.
  const { intensity, muted, onChange: _onChange, storageKey: _storageKey, date: _date, loadEngine: _loadEngine, ...look } = options
  // `tokens` and the like are usually inline objects: compare by content, not identity.
  const lookKey = JSON.stringify(look)
  useEffect(() => fx?.setOptions({ ...look, tokens: look.tokens }), [fx, lookKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (fx && intensity !== undefined) fx.setIntensity(intensity)
  }, [fx, intensity])
  useEffect(() => {
    if (fx && muted !== undefined) fx.setMuted(muted)
  }, [fx, muted])
  return fx
}

/** Renders nothing: the effect lives in its own fixed layer on `<body>`. `<SeasonFx season="halloween" />` */
export const SeasonFx = (options: SeasonFxOptions): null => {
  useSeasonFx(options)
  return null
}

export type { SeasonFxOptions }
