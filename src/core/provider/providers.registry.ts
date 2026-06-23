import type { Provider } from '@/core/provider/provider.interface.js'

export class ProvidersRegistry {
  private providers: Map<string, Provider> = new Map()

  register(provider: Provider): ProvidersRegistry {
    this.providers.set(provider.providerId, provider)
    return this
  }

  get(id: string): Provider | undefined {
    return this.providers.get(id)
  }

  getAll(): Provider[] {
    return Array.from(this.providers.values())
  }
}
