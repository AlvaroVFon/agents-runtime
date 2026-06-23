import type { TokenEstimator } from '@/core/estimator/token_estimator.interface.js'

export class CharDiv4TokenEstimator implements TokenEstimator {
  estimate(text: string): number {
    return Math.ceil(text.length / 4)
  }
}
