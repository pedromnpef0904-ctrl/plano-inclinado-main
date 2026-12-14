import React, { useEffect, useRef, useState } from 'react';
import { Bot, Check, Send, Sparkles, Trash2, X } from 'lucide-react';
import {
  answerLocally,
  sanitizeParamPatch,
  type ChatAction,
  type ChatResponse,
} from '../chat/localTutor';
import type {
  ForceBreakdown,
  SimulationParams,
  SimulationState,
} from '../physics/types';
import { MathTex } from './MathTex';

interface PhysicsChatWidgetProps {
  isOpen: boolean;
  onClose: () => void;
  params: SimulationParams;
  state: SimulationState;
  forces: ForceBreakdown;
  onApplyAction: (action: ChatAction) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: 'gemini' | 'local';
  appliedAction?: boolean;
}

const QUICK_PROMPTS = [
  'Por que o bloco faz isso?',
  'Qual ângulo faz escorregar?',
  'Ativa polia na Lua com gelo',
  'Me dê um mini-desafio',
];

/**
 * Renders lightweight inline LaTeX ($...$) and **bold** inside chat bubbles.
 */
const RichMathText: React.FC<{ text: string }> = ({ text }) => {
  // Split by inline LaTeX $...$
  const mathParts = text.split(/(\$[^$]+\$)/g);

  return (
    <span className="leading-relaxed">
      {mathParts.map((part, idx) => {
        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          return <MathTex key={idx} tex={part.slice(1, -1)} className="mx-0.5" />;
        }
        // Handle **bold** inside plain text chunks
        const boldParts = part.split(/(\*\*[^*]+\*\*)/g);
        return (
          <React.Fragment key={idx}>
            {boldParts.map((bp, bIdx) =>
              bp.startsWith('**') && bp.endsWith('**') && bp.length > 4 ? (
                <strong key={bIdx} className="font-semibold text-[var(--text-primary)]">
                  {bp.slice(2, -2)}
                </strong>
              ) : (
                <React.Fragment key={bIdx}>{bp}</React.Fragment>
              )
            )}
          </React.Fragment>
        );
      })}
    </span>
  );
};

export const PhysicsChatWidget: React.FC<PhysicsChatWidgetProps> = ({
  isOpen,
  onClose,
  params,
  state,
  forces,
  onApplyAction,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [lastSource, setLastSource] = useState<'idle' | 'gemini' | 'local'>('idle');
  const [activeProvider, setActiveProvider] = useState<string>('IA');
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading, isOpen]);

  if (!isOpen) return null;

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setIsLoading(true);

    const compactContext = {
      angleDeg: params.angleDeg,
      rampLength: params.rampLength,
      mass1: params.mass1,
      mass2: params.pulleyEnabled ? params.mass2 : 0,
      pulleyEnabled: params.pulleyEnabled,
      realPulley: params.realPulley,
      muStatic: params.muStatic,
      muKinetic: params.muKinetic,
      gravity: params.gravity,
      externalForce: params.externalForce,
      position: Number(state.position.toFixed(2)),
      velocity: Number(state.velocity.toFixed(2)),
      acceleration: Number(forces.acceleration.toFixed(2)),
      status: forces.status,
      normal: Number(forces.normal.toFixed(1)),
      weight1Parallel: Number(forces.weight1Parallel.toFixed(1)),
      frictionForce: Number(forces.frictionForce.toFixed(1)),
      maxStaticFriction: Number(forces.maxStaticFriction.toFixed(1)),
      tension1: Number(forces.tension1.toFixed(1)),
      tension2: Number(forces.tension2.toFixed(1)),
      kineticEnergy: Number(forces.kineticTotal.toFixed(1)),
      potentialEnergy: Number(forces.potentialTotal.toFixed(1)),
      frictionLoss: Number(state.frictionEnergyLoss.toFixed(1)),
      impactLoss: Number(state.impactEnergyLoss.toFixed(1)),
    };

    let response: ChatResponse | null = null;

    try {
      // 1. Try Gemini Serverless Function (/api/chat) with strict 9s client timeout
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 9000);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            message: trimmed,
            history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
            context: compactContext,
          }),
        });

        if (res.ok) {
          const data = (await res.json()) as {
            fallback?: boolean;
            reason?: string;
            detail?: string;
            provider?: string;
            reply?: string;
            actions?: ChatAction;
          };
          if (data.fallback) {
            setFallbackReason(data.reason ?? 'unknown');
            console.warn('[Tutor IA fallback]', data.reason, data.detail ?? '');
          } else if (typeof data.reply === 'string' && data.reply.trim()) {
            setFallbackReason(null);
            setActiveProvider(data.provider === 'groq' ? 'Groq IA' : 'Gemini IA');
            const cleanParams = sanitizeParamPatch(data.actions?.params, params);
            const cleanPlayback =
              data.actions?.playback === 'play' ||
              data.actions?.playback === 'pause' ||
              data.actions?.playback === 'reset'
                ? data.actions.playback
                : undefined;

            response = {
              source: 'gemini',
              reply: data.reply.trim(),
              actions:
                cleanParams || cleanPlayback
                  ? { params: cleanParams, playback: cleanPlayback }
                  : undefined,
            };
          }
        } else {
          setFallbackReason(`http_${res.status}`);
          console.warn('[Tutor IA fallback] HTTP', res.status);
        }
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        setFallbackReason(isAbort ? 'timeout' : 'offline');
        console.warn('[Tutor IA fallback]', isAbort ? 'timeout (9s)' : 'offline');
      } finally {
        window.clearTimeout(timeoutId);
      }

      // 2. Automatic zero-cost fallback to Local Intelligent Physics Tutor
      if (!response) {
        response = answerLocally(trimmed, params, state, forces);
      }

      const hasAction = Boolean(response.actions?.params || response.actions?.playback);
      if (hasAction && response.actions) {
        onApplyAction(response.actions);
      }

      setLastSource(response.source);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: response!.reply,
          source: response!.source,
          appliedAction: hasAction,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed right-3 bottom-3 left-3 z-50 flex h-[430px] max-h-[75dvh] flex-col overflow-hidden rounded-3xl border shadow-2xl sm:right-5 sm:bottom-5 sm:left-auto sm:w-[375px]"
      style={{
        backgroundColor: 'var(--chat-bg)',
        borderColor: 'var(--chat-border)',
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-4 py-3"
        style={{ borderColor: 'var(--chat-border)' }}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-violet-500 text-white shadow-md shadow-violet-500/25">
            <Bot className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <div className="font-display text-xs font-bold text-[var(--text-primary)]">
              Tutor de Física
            </div>
            <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
              <Sparkles className="h-2.5 w-2.5 text-[var(--accent-cyan)]" />
              {lastSource === 'gemini'
                ? `${activeProvider} ativo`
                : lastSource === 'idle'
                  ? 'Tutor IA • Pronto'
                  : fallbackReason === 'no_api_key'
                    ? 'Tutor Local (sem chave IA)'
                    : fallbackReason === 'quota_exceeded'
                      ? 'Tutor Local (cota grátis atingida)'
                      : 'Tutor Local (fallback)'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Limpar conversa"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-white/10 hover:text-[var(--text-primary)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Fechar tutor"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-white/10 hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Message List */}
      <div
        ref={scrollRef}
        className="glass-scroll flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3 text-xs"
      >
        {messages.length === 0 ? (
          <div className="space-y-3 py-2">
            <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
              Pergunte qualquer coisa sobre o experimento na tela ou peça para eu montar um cenário!
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  style={{
                    backgroundColor: 'var(--chat-surface)',
                    borderColor: 'var(--chat-border)',
                  }}
                  className="cursor-pointer rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-cyan-400/50 hover:text-[var(--text-primary)]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                style={
                  msg.role === 'assistant'
                    ? {
                        backgroundColor: 'var(--chat-surface)',
                        borderColor: 'var(--chat-border)',
                      }
                    : undefined
                }
                className={`max-w-[90%] rounded-2xl px-3 py-2 text-[12px] ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-cyan-500/25 to-violet-500/25 text-[var(--text-primary)] ring-1 ring-cyan-400/40'
                    : 'border text-[var(--text-primary)]'
                }`}
              >
                <RichMathText text={msg.content} />
                {msg.appliedAction && (
                  <div className="mt-1.5 flex items-center gap-1 text-[10px] font-semibold text-[var(--accent-emerald)]">
                    <Check className="h-3 w-3" />
                    Simulação atualizada
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex items-start">
            <div
              style={{
                backgroundColor: 'var(--chat-surface)',
                borderColor: 'var(--chat-border)',
              }}
              className="rounded-2xl border px-3 py-2 text-[11px] text-[var(--text-muted)]"
            >
              Calculando resposta...
            </div>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        style={{ borderColor: 'var(--chat-border)' }}
        className="flex items-center gap-2 border-t p-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte ou dê um comando..."
          maxLength={400}
          style={{
            backgroundColor: 'var(--chat-surface)',
            borderColor: 'var(--chat-border)',
          }}
          className="flex-1 rounded-xl border px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          aria-label="Enviar mensagem"
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
};
