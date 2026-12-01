export function parseDecimalInput(value: string): number {
  return Number.parseFloat(value.replace(',', '.'))
}
