import OpenAI from 'openai';

let client: OpenAI | undefined;

/** Initialize on demand so builds do not require a runtime API key. */
export function getOpenAI(): OpenAI {
  if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not configured');
  return client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}
