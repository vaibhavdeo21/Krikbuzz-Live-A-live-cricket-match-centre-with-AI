import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';

export interface LlmProvider {
  readonly name: 'gemini' | 'deterministic';
  generateText(prompt: string, options?: { maxTokens?: number; temperature?: number }): Promise<string | null>;
}

class GeminiProvider implements LlmProvider {
  public readonly name = 'gemini' as const;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async generateText(
    prompt: string,
    options: { maxTokens?: number; temperature?: number } = {}
  ): Promise<string | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(this.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: options.temperature ?? 0.2,
              maxOutputTokens: options.maxTokens ?? 200,
            },
          }),
        }
      );

      if (!response.ok) return null;
      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      return text && text.length > 0 ? text : null;
    } catch (error) {
      logger.warn('LLM provider request failed; falling back to deterministic engine', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}

class DeterministicFallbackProvider implements LlmProvider {
  public readonly name = 'deterministic' as const;

  async generateText(): Promise<string | null> {
    return null;
  }
}

export function getLlmProvider(): LlmProvider {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const provider = (process.env.AI_PROVIDER ?? 'gemini').toLowerCase();

  if (apiKey && provider === 'gemini' && env.NODE_ENV !== 'test') {
    return new GeminiProvider(apiKey);
  }

  return new DeterministicFallbackProvider();
}

export function getAiStatus() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const configured = Boolean(apiKey);
  return {
    provider: (configured && env.NODE_ENV !== 'test' ? 'gemini' : 'deterministic') as
      | 'gemini'
      | 'deterministic',
    apiKeyConfigured: configured,
  };
}
