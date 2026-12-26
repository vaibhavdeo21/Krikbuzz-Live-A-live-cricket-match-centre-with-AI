import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  category?: 'harassment' | 'hate_speech' | 'threat' | 'abusive' | 'spam';
  provider: 'gemini' | 'fallback';
}

const ABUSIVE_PATTERNS: Array<{
  regex: RegExp;
  category: NonNullable<ModerationResult['category']>;
  reason: string;
}> = [
  {
    regex: /\b(kill\s+you|murder\s+you|i\s+will\s+hurt|death\s+threat|bomb\s+the)\b/i,
    category: 'threat',
    reason: 'Message rejected: violent threats are not permitted.',
  },
  {
    regex: /\b(fuck|fucking|shit|bitch|asshole|bastard|dickhead|motherfucker|cunt|whore|slut)\b/i,
    category: 'abusive',
    reason: 'Message rejected: abusive or profane language is not permitted.',
  },
  {
    regex: /\b(idiot|moron|loser|scumbag|trash\s+human|go\s+die)\b/i,
    category: 'harassment',
    reason: 'Message rejected: harassment or personal attacks are not permitted.',
  },
  {
    regex: /\b(hate\s+all\s+\w+|racial\s+slur|subhuman|vermin)\b/i,
    category: 'hate_speech',
    reason: 'Message rejected: hate speech is not permitted.',
  },
];

function runLocalFallbackModeration(text: string): ModerationResult {
  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.regex.test(text)) {
      return {
        allowed: false,
        category: pattern.category,
        reason: pattern.reason,
        provider: 'fallback',
      };
    }
  }

  // Spam heuristics: 10+ repeated identical characters or 3+ URLs in one message
  if (/(.)\1{9,}/.test(text)) {
    return {
      allowed: false,
      category: 'spam',
      reason: 'Message rejected: repetitive character spam detected.',
      provider: 'fallback',
    };
  }

  const urlMatches = text.match(/https?:\/\/\S+/gi);
  if (urlMatches && urlMatches.length >= 3) {
    return {
      allowed: false,
      category: 'spam',
      reason: 'Message rejected: excessive links/spam detected.',
      provider: 'fallback',
    };
  }

  return { allowed: true, provider: 'fallback' };
}

async function callGeminiModeration(text: string, apiKey: string): Promise<ModerationResult | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `You are a sports chat content moderator. Classify whether this cricket fan chat message contains harassment, hate speech, threats, abusive language, or spam. Reply with ONLY valid JSON: {"allowed": boolean, "category": "none"|"harassment"|"hate_speech"|"threat"|"abusive"|"spam", "reason": string}.\nMessage: ${JSON.stringify(text)}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0, maxOutputTokens: 120 },
        }),
      }
    );

    if (!response.ok) return null;
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return null;

    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    const parsed = JSON.parse(jsonMatch[0]) as {
      allowed?: boolean;
      category?: ModerationResult['category'] | 'none';
      reason?: string;
    };

    if (typeof parsed.allowed !== 'boolean') return null;

    return {
      allowed: parsed.allowed,
      category: parsed.category && parsed.category !== 'none' ? parsed.category : undefined,
      reason: parsed.allowed
        ? undefined
        : parsed.reason || 'Message rejected by content moderation.',
      provider: 'gemini',
    };
  } catch (error) {
    logger.warn('Gemini moderation unavailable; using fallback', {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function moderateMessage(text: string): Promise<ModerationResult> {
  // Always run deterministic safety checks first so abusive content is never accepted
  const localResult = runLocalFallbackModeration(text);
  if (!localResult.allowed) {
    return localResult;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey && env.NODE_ENV !== 'test') {
    const aiResult = await callGeminiModeration(text, apiKey);
    if (aiResult) {
      return aiResult;
    }
  }

  return localResult;
}
