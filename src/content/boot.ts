import { startContentRouter } from './router'

try {
  startContentRouter()
} catch (error) {
  console.error('AICorgi: content failed to boot', error)
}
