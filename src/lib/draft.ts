import { useCallback, useEffect, useRef, useState } from 'react'

const PREFIX = 'draft:'

export function clearDrafts() {
  for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k)
}
function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

/**
 * 入力途中の内容を端末に自動保存する。保存・破棄したら clear を呼ぶ。
 * key を変えるときは、コンポーネントの key も変えて作り直すこと。
 */
export function useDraft<T extends object>(key: string, initial: T) {
  const first = useRef(initial)
  const [restored, setRestored] = useState(() => read<T>(key) !== null)
  const [value, setValue] = useState<T>(() => ({ ...initial, ...read<T>(key) }))
  const [dirty, setDirty] = useState(restored)
  const done = useRef(false)

  useEffect(() => {
    if (!dirty || done.current) return
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value))
    } catch {
      // 容量不足などで下書きを残せなくても、入力自体は続けられる
    }
  }, [key, value, dirty])

  const patch = useCallback((p: Partial<T>) => {
    setDirty(true)
    setValue((v) => ({ ...v, ...p }))
  }, [])
  const clear = useCallback(() => {
    done.current = true
    localStorage.removeItem(PREFIX + key)
  }, [key])
  const discard = useCallback(() => {
    localStorage.removeItem(PREFIX + key)
    setDirty(false)
    setRestored(false)
    setValue(first.current)
  }, [key])
  return { value, patch, clear, discard, restored, dirty }
}
