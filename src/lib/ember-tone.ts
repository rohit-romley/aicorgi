export type EmberTone = 'leaf' | 'caramel' | 'cascara' | 'wash' | 'neutral'

export function matchScoreTone(score: number): EmberTone {
  if (score >= 70) return 'leaf'
  if (score >= 50) return 'caramel'
  return 'cascara'
}
