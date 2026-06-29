import { CharDiv4TokenEstimator } from '@/adapters/estimator/char_div4_token_estimator.adapter.js'
import { OllamaProvider } from '@/adapters/providers/ollama/provider.adapter.js'
import type { ConfigService } from '@/core/config/config.interface.js'
import type { TokenEstimator } from '@/core/estimator/token_estimator.interface.js'
import { ProviderId } from '@/core/provider/provider_id.js'
import { ProvidersRegistry } from '@/core/provider/providers.registry.js'
import { OpenAI } from 'openai'
import ollama from 'ollama'
import { OpenAIProvider } from '@/adapters/providers/openai/provider.adapter.js'
import type { Provider } from '@/core/provider/provider.interface.js'

export class ProvidersWire {
  private readonly providers: ProvidersRegistry = new ProvidersRegistry()

  constructor(
    private readonly config: ConfigService,
    private readonly tokenEstimator: TokenEstimator = new CharDiv4TokenEstimator(),
  ) {}

  initialize(): Provider[] {
    const ollamaProvider = new OllamaProvider(ProviderId.Ollama, ollama, this.tokenEstimator)
    const openaiProvider = new OpenAIProvider(
      ProviderId.OpenAI,
      new OpenAI({
        apiKey: this.config.get('openaiApiKey'),
        baseURL: this.config.get('openaiBaseUrl') || undefined,
      }),
      this.tokenEstimator,
    )

    return this.providers.register(ollamaProvider).register(openaiProvider).getAll()
  }
}
