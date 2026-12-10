export const storageOptions = ['200Mi', '400Mi', '600Mi', '800Mi', '1Gi', '2Gi']

export function formatBytes(value: number | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let scaled = Math.abs(value)
  let index = 0
  while (scaled >= 1024 && index < units.length - 1) { scaled /= 1024; index += 1 }
  return `${value < 0 ? '-' : ''}${scaled.toFixed(index > 1 ? 1 : 0)} ${units[index]}`
}
