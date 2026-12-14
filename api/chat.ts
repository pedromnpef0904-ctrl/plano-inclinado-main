// Vercel Serverless Function — Ultra-Fast Free AI Tutor Proxy
// Supports:
//  1) Optional GROQ_API_KEY (free tier, no card, ~0.4s latency, high availability)
//  2) GEMINI_API_KEY (free tier, no card, parallel race across top models with 7.5s budget)
//  3) Automatic graceful fallback signal to the Local Physics Tutor

declare const process: {
  env: Record<string, string | undefined>;
};

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface RequestBody {
  message?: string;
  history?: IncomingMessage[];
  context?: Record<string, unknown>;
}

const rateMap = new Map<string, { count: number; resetAt: number }>();
const MAX_REQ_PER_MIN = 20;

let cachedGeminiModels: string[] | null = null;
const blacklistedModels = new Set<string>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= MAX_REQ_PER_MIN) return false;
  entry.count += 1;
  return true;
}

const SYSTEM_PROMPT = `Você é o Tutor de Física integrado a um simulador interativo de Plano Inclinado (com polia ideal/real, contrapeso m₂, atrito estático/cinético e conservação de energia).
Regras obrigatórias:
1. Responda sempre em português do Brasil, de forma clara, didática e CONCISA (máximo 3-4 frases curtas).
2. Use notação LaTeX inline com cifrão simples ($...$) para equações e grandezas (ex: $P_{1x} = m_1 g \\sin\\theta$). Nunca use $$ em bloco.
3. Use os valores exatos do estado atual fornecido no contexto JSON.
4. Responda em texto normal (NÃO envolva a resposta inteira em JSON).
5. SOMENTE se a usuária pedir para alterar parâmetros ou controlar a simulação (ângulo, massa, planeta, superfície, polia, simular, pausar, resetar), adicione na última linha a tag exata:
<ACTIONS>{"params":{"angleDeg":30,"pulleyEnabled":true,"mass2":8},"playback":"play"}</ACTIONS>
Campos válidos em params: angleDeg, mass1, mass2, pulleyEnabled, realPulley, muStatic, muKinetic, gravity, initialVelocity, externalForce. Valores válidos em playback: "play", "pause", "reset".`;

function parseModelOutput(rawText: string): { reply: string; actions?: unknown } | null {
  let actions: unknown;
  let reply = rawText;

  const actionMatch = rawText.match(/<ACTIONS>\s*([\s\S]*?)\s*<\/ACTIONS>/i);
  if (actionMatch && actionMatch[1]) {
    try {
      actions = JSON.parse(actionMatch[1]);
    } catch {
      // Ignore malformed optional action JSON while keeping the text reply
    }
    reply = rawText.replace(actionMatch[0], '').trim();
  }

  reply = reply.replace(/^```[\w]*\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!reply) return null;

  return { reply, actions };
}

async function callGroq(
  apiKey: string,
  history: IncomingMessage[],
  contextStr: string,
  userMessage: string
): Promise<{ ok: true; reply: string; actions?: unknown; model: string } | { ok: false; error: string }> {
  const models = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history.map((m) => ({ role: m.role, content: String(m.content).slice(0, 400) })),
    {
      role: 'user',
      content: `Estado atual (JSON): ${contextStr}\n\nUsuária: ${userMessage}`,
    },
  ];

  const errors: string[] = [];
  for (const model of models) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(5500),
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.35,
          max_tokens: 450,
        }),
      });

      if (!res.ok) {
        errors.push(`groq/${model} (${res.status})`);
        if (res.status === 401 || res.status === 403) break;
        continue;
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawText = data.choices?.[0]?.message?.content?.trim() ?? '';
      const parsed = parseModelOutput(rawText);
      if (parsed) {
        return { ok: true, reply: parsed.reply, actions: parsed.actions, model: `groq/${model}` };
      }
      errors.push(`groq/${model} empty`);
    } catch (err) {
      errors.push(`groq/${model}: ${err instanceof Error ? err.message : 'timeout'}`);
    }
  }
  return { ok: false, error: errors.join(' | ') };
}

async function discoverGeminiModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}&pageSize=100`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (!res.ok) return ['gemini-flash-lite-latest', 'gemini-flash-latest'];
    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
      }>;
    };

    const eligible = (data.models ?? [])
      .filter((m) => {
        const name = (m.name ?? '').replace(/^models\//, '').toLowerCase();
        const methods = m.supportedGenerationMethods ?? [];
        if (!methods.includes('generateContent')) return false;
        if (blacklistedModels.has(name)) return false;
        if (/^gemini-(1|2)\./.test(name)) return false;
        const isLightGemini = name.includes('gemini') && name.includes('flash');
        const isGemma = name.includes('gemma') && name.includes('it');
        if (!isLightGemini && !isGemma) return false;
        if (/(image|tts|audio|live|embedding|computer|robotics|vision|thinking)/.test(name)) {
          return false;
        }
        return true;
      })
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter(Boolean);

    if (eligible.length === 0) return ['gemini-flash-lite-latest', 'gemini-flash-latest'];

    const rank = (name: string) => {
      if (name === 'gemini-flash-lite-latest') return 100;
      if (name === 'gemini-flash-latest') return 96;
      if (name.startsWith('gemma')) return 92;
      const ver = parseFloat(name.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? '3');
      let s = 70 + ver * 4;
      if (name.includes('preview')) s -= 15;
      if (name.includes('exp')) s -= 25;
      return s;
    };

    eligible.sort((a, b) => rank(b) - rank(a));
    return eligible.slice(0, 6);
  } catch {
    return ['gemini-flash-lite-latest', 'gemini-flash-latest'];
  }
}

async function callSingleGemini(
  model: string,
  apiKey: string,
  contents: Array<{ role: string; parts: Array<{ text: string }> }>,
  timeoutMs: number
): Promise<{ reply: string; actions?: unknown; model: string }> {
  const isGemma = model.startsWith('gemma');

  const payload: Record<string, unknown> = isGemma
    ? {
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${SYSTEM_PROMPT}\n\n${
                  contents[contents.length - 1]?.parts[0]?.text ?? ''
                }`,
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.35, maxOutputTokens: 450 },
      }
    : {
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.35, maxOutputTokens: 450 },
      };

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify(payload),
    }
  );

  if (!response.ok) {
    if (response.status === 404) {
      blacklistedModels.add(model);
    }
    let msg = `${model} (${response.status})`;
    try {
      const errJson = (await response.json()) as { error?: { message?: string } };
      if (errJson.error?.message) {
        msg = `${model} (${response.status}): ${errJson.error.message.slice(0, 120)}`;
      }
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const rawText = parts
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('')
    .trim();

  const parsed = parseModelOutput(rawText);
  if (!parsed) {
    throw new Error(`${model}: empty_reply`);
  }
  return { reply: parsed.reply, actions: parsed.actions, model };
}

export default async function handler(
  req: {
    method?: string;
    headers?: Record<string, string | string[] | undefined>;
    body?: RequestBody | string;
  },
  res: { status: (code: number) => { json: (data: unknown) => void } }
) {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  // Safe read-only diagnostic endpoint (never exposes keys)
  if (req.method === 'GET') {
    const geminiModels = geminiKey ? await discoverGeminiModels(geminiKey) : [];
    return res.status(200).json({
      ok: true,
      hasGroqKey: Boolean(groqKey),
      hasGeminiKey: Boolean(geminiKey),
      geminiModels,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!groqKey && !geminiKey) {
    return res.status(200).json({ fallback: true, reason: 'no_api_key' });
  }

  const forwarded = req.headers?.['x-forwarded-for'];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || 'anon';
  if (!checkRateLimit(ip)) {
    return res.status(200).json({ fallback: true, reason: 'rate_limited' });
  }

  let body: RequestBody = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as RequestBody;
    } catch {
      return res.status(400).json({ error: 'JSON inválido.' });
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body;
  }

  const userMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 600) : '';
  if (!userMessage) {
    return res.status(400).json({ error: 'Mensagem vazia.' });
  }

  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
  const contextStr = JSON.stringify(body.context ?? {});
  const errors: string[] = [];

  // 1. Prefer Groq if configured (blazing fast ~0.4s & rarely congested!)
  if (groqKey) {
    const groqRes = await callGroq(groqKey, history, contextStr, userMessage);
    if (groqRes.ok && 'reply' in groqRes) {
      return res.status(200).json({
        source: 'gemini',
        provider: 'groq',
        model: groqRes.model,
        reply: groqRes.reply,
        actions: groqRes.actions,
      });
    }
    if ('error' in groqRes) {
      errors.push(groqRes.error);
    }
  }

  // 2. Race top 2 Gemini/Gemma models IN PARALLEL with generous 7.2s timeout
  if (geminiKey) {
    try {
      if (!cachedGeminiModels || cachedGeminiModels.length === 0) {
        cachedGeminiModels = await discoverGeminiModels(geminiKey);
      }
      const candidates = cachedGeminiModels
        .filter((m) => !blacklistedModels.has(m))
        .slice(0, 2);

      const contents = [
        ...history.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(m.content).slice(0, 400) }],
        })),
        {
          role: 'user',
          parts: [
            {
              text: `Estado atual (JSON): ${contextStr}\n\nUsuária: ${userMessage}`,
            },
          ],
        },
      ];

      const winner = await Promise.any(
        candidates.map((m) => callSingleGemini(m, geminiKey, contents, 7200))
      );

      // Promote winner to front of cache
      cachedGeminiModels = [
        winner.model,
        ...cachedGeminiModels.filter((m) => m !== winner.model),
      ];

      return res.status(200).json({
        source: 'gemini',
        provider: 'gemini',
        model: winner.model,
        reply: winner.reply,
        actions: winner.actions,
      });
    } catch (err) {
      if (err instanceof AggregateError) {
        errors.push(...err.errors.map((e) => (e instanceof Error ? e.message : String(e))));
      } else {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
  }

  return res.status(200).json({
    fallback: true,
    reason: errors.some((e) => e.includes('(429)')) ? 'quota_exceeded' : 'upstream_error',
    detail: errors.join(' | '),
  });
}
