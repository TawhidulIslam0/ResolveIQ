import type { TokenPairResponse } from './types';

let tokenPair: TokenPairResponse | null = null;
const listeners = new Set<(tokens: TokenPairResponse | null) => void>();

export function getTokenPair(): TokenPairResponse | null {
  return tokenPair;
}

export function setTokenPair(tokens: TokenPairResponse | null): void {
  tokenPair = tokens;
  listeners.forEach((listener) => listener(tokens));
}

export function subscribeToTokenPair(
  listener: (tokens: TokenPairResponse | null) => void,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
