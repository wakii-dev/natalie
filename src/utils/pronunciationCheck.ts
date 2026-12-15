function normalizeSpeechText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

export interface PronunciationEvaluation {
  matched: boolean;
  score: number; // 0..1
  spokenNormalized: string;
  expectedNormalized: string;
}

export function evaluatePronunciationMatch(
  spoken: string,
  expected: string
): PronunciationEvaluation {
  const spokenNorm = normalizeSpeechText(spoken);
  const expectedNorm = normalizeSpeechText(expected);

  if (!spokenNorm || !expectedNorm) {
    return {
      matched: false,
      score: 0,
      spokenNormalized: spokenNorm,
      expectedNormalized: expectedNorm,
    };
  }

  if (spokenNorm === expectedNorm || spokenNorm.includes(expectedNorm)) {
    return {
      matched: true,
      score: 1,
      spokenNormalized: spokenNorm,
      expectedNormalized: expectedNorm,
    };
  }

  const expectedTokens = expectedNorm.split(' ').filter(Boolean);
  const spokenTokens = spokenNorm.split(' ').filter(Boolean);

  if (expectedTokens.length === 1 && spokenTokens.length > 0) {
    let bestWordScore = 0;
    for (const token of spokenTokens) {
      const dist = levenshtein(token, expectedTokens[0]);
      const maxLen = Math.max(token.length, expectedTokens[0].length);
      const sim = maxLen > 0 ? Math.max(0, 1 - dist / maxLen) : 0;
      if (sim > bestWordScore) bestWordScore = sim;
    }
    return {
      matched: bestWordScore >= 0.72,
      score: Math.round(bestWordScore * 100) / 100,
      spokenNormalized: spokenNorm,
      expectedNormalized: expectedNorm,
    };
  }

  let matchedTokens = 0;
  for (const exp of expectedTokens) {
    const ok = spokenTokens.some((tok) => {
      if (tok === exp) return true;
      const maxLen = Math.max(tok.length, exp.length);
      return maxLen >= 4 && levenshtein(tok, exp) <= 1;
    });
    if (ok) matchedTokens += 1;
  }

  const tokenRatio = expectedTokens.length > 0 ? matchedTokens / expectedTokens.length : 0;
  const distAll = levenshtein(spokenNorm, expectedNorm);
  const maxAll = Math.max(spokenNorm.length, expectedNorm.length);
  const charRatio = maxAll > 0 ? Math.max(0, 1 - distAll / maxAll) : 0;
  const score = Math.round(Math.max(tokenRatio, charRatio) * 100) / 100;

  return {
    matched: score >= 0.68,
    score,
    spokenNormalized: spokenNorm,
    expectedNormalized: expectedNorm,
  };
}
