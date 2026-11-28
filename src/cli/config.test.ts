import { describe, expect, test } from 'bun:test';
import { validateConfig, type Config } from './config';
import { DEFAULT_PROVIDER_ID, PROVIDER_IDS } from '../types';

const baseConfig = {
  github: { token: 'github-token' },
  notion: { token: 'notion-token', parentPageId: 'page-id' },
  localReposDir: '~/repos',
};

describe('validateConfig provider configuration', () => {
  test('accepts environment-backed API providers without persisted API keys', () => {
    const config: Config = {
      ...baseConfig,
      ai: {
        defaultProvider: 'openai',
        providers: {
          openai: { model: 'gpt-5.6-sol' },
          anthropic: {},
        },
      },
    };

    expect(validateConfig(config)).toEqual([]);
  });

  test('requires WatsonX fields only when WatsonX is the unified default', () => {
    const config: Config = {
      ...baseConfig,
      ai: {
        defaultProvider: 'watsonx',
        providers: { watsonx: {} },
      },
    };

    expect(validateConfig(config)).toContain('WatsonX project ID is required');
  });

  test('does not require WatsonX credentials when config.ai is absent', () => {
    const previous = process.env.WATSONX_API_KEY;
    delete process.env.WATSONX_API_KEY;
    try {
      expect(validateConfig({ ...baseConfig } as Config)).toEqual([]);
    } finally {
      if (previous !== undefined) process.env.WATSONX_API_KEY = previous;
    }
  });

  test('defaults to claude-code', () => {
    expect(DEFAULT_PROVIDER_ID).toBe('claude-code');
    expect(PROVIDER_IDS.slice(0, 2)).toEqual(['claude-code', 'anthropic']);
  });
});
