import { clamp, degToRad } from '../physics/engine';
import type {
  ForceBreakdown,
  SimulationParams,
  SimulationState,
} from '../physics/types';

export interface ChatAction {
  params?: Partial<SimulationParams>;
  playback?: 'play' | 'pause' | 'reset';
}

export interface ChatResponse {
  reply: string;
  actions?: ChatAction;
  source: 'gemini' | 'local';
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function extractNumberAfter(text: string, patterns: RegExp[]): number | null {
  for (const re of patterns) {
    const match = text.match(re);
    if (match && match[1]) {
      const val = parseFloat(match[1].replace(',', '.'));
      if (!Number.isNaN(val)) return val;
    }
  }
  return null;
}

/**
 * Validates and clamps any parameter patch (from local parser OR LLM JSON output)
 * so the physics simulation can never receive invalid or out-of-range values.
 */
export function sanitizeParamPatch(
  patch: Partial<SimulationParams> | undefined,
  current: SimulationParams
): Partial<SimulationParams> | undefined {
  if (!patch || typeof patch !== 'object') return undefined;
  const clean: Partial<SimulationParams> = {};

  if (typeof patch.angleDeg === 'number' && Number.isFinite(patch.angleDeg)) {
    clean.angleDeg = Math.round(clamp(patch.angleDeg, 0, 85) * 2) / 2;
  }
  if (typeof patch.rampLength === 'number' && Number.isFinite(patch.rampLength)) {
    clean.rampLength = Math.round(clamp(patch.rampLength, 3, 25) * 2) / 2;
  }
  if (typeof patch.mass1 === 'number' && Number.isFinite(patch.mass1)) {
    clean.mass1 = Math.round(clamp(patch.mass1, 0.1, 50) * 10) / 10;
  }
  if (typeof patch.mass2 === 'number' && Number.isFinite(patch.mass2)) {
    clean.mass2 = Math.round(clamp(patch.mass2, 0.1, 50) * 10) / 10;
  }
  if (typeof patch.muStatic === 'number' && Number.isFinite(patch.muStatic)) {
    clean.muStatic = Math.round(clamp(patch.muStatic, 0, 1.2) * 100) / 100;
  }
  if (typeof patch.muKinetic === 'number' && Number.isFinite(patch.muKinetic)) {
    const maxMu = clean.muStatic ?? current.muStatic;
    clean.muKinetic = Math.round(clamp(patch.muKinetic, 0, maxMu) * 100) / 100;
  }
  if (typeof patch.gravity === 'number' && Number.isFinite(patch.gravity)) {
    clean.gravity = Math.round(clamp(patch.gravity, 0.5, 30) * 100) / 100;
  }
  if (typeof patch.externalForce === 'number' && Number.isFinite(patch.externalForce)) {
    clean.externalForce = Math.round(clamp(patch.externalForce, -150, 150));
  }
  if (typeof patch.initialVelocity === 'number' && Number.isFinite(patch.initialVelocity)) {
    clean.initialVelocity = Math.round(clamp(patch.initialVelocity, -15, 15) * 2) / 2;
  }
  if (typeof patch.initialPosition === 'number' && Number.isFinite(patch.initialPosition)) {
    const maxL = clean.rampLength ?? current.rampLength;
    clean.initialPosition = Math.round(clamp(patch.initialPosition, 0, maxL) * 10) / 10;
  }
  if (typeof patch.pulleyEnabled === 'boolean') {
    clean.pulleyEnabled = patch.pulleyEnabled;
  }
  if (typeof patch.realPulley === 'boolean') {
    clean.realPulley = patch.realPulley;
  }
  if (typeof patch.pulleyMass === 'number' && Number.isFinite(patch.pulleyMass)) {
    clean.pulleyMass = Math.round(clamp(patch.pulleyMass, 0.2, 25) * 10) / 10;
  }
  if (typeof patch.pulleyRadius === 'number' && Number.isFinite(patch.pulleyRadius)) {
    clean.pulleyRadius = Math.round(clamp(patch.pulleyRadius, 0.05, 0.8) * 100) / 100;
  }
  if (patch.pulleyShape === 'disk' || patch.pulleyShape === 'hoop') {
    clean.pulleyShape = patch.pulleyShape;
  }
  if (
    typeof patch.pulleyBearingFriction === 'number' &&
    Number.isFinite(patch.pulleyBearingFriction)
  ) {
    clean.pulleyBearingFriction =
      Math.round(clamp(patch.pulleyBearingFriction, 0, 15) * 10) / 10;
  }

  return Object.keys(clean).length > 0 ? clean : undefined;
}

/**
 * Fast, 100% free local physics tutor & natural command parser.
 * Used as automatic fallback whenever Gemini API is unavailable or rate-limited.
 */
export function answerLocally(
  message: string,
  params: SimulationParams,
  state: SimulationState,
  forces: ForceBreakdown
): ChatResponse {
  const norm = normalize(message);
  const isQuestion =
    message.includes('?') ||
    /^(qual|quais|por que|porque|como|quando|quanto|o que|explica|explique)\b/.test(norm);

  const patch: Partial<SimulationParams> = {};
  const appliedNotes: string[] = [];
  let playback: ChatAction['playback'];

  // 1. Parse natural-language simulation commands (skip parameter mutations on pure questions)
  if (!isQuestion) {
    if (/\blua\b/.test(norm)) {
      patch.gravity = 1.62;
      appliedNotes.push('Lua ($g = 1.62\\,\\text{m/s}^2$)');
    } else if (/\bmarte\b/.test(norm)) {
      patch.gravity = 3.72;
      appliedNotes.push('Marte ($g = 3.72\\,\\text{m/s}^2$)');
    } else if (/\bjupiter\b/.test(norm)) {
      patch.gravity = 24.79;
      appliedNotes.push('Júpiter ($g = 24.79\\,\\text{m/s}^2$)');
    } else if (/\bterra\b/.test(norm)) {
      patch.gravity = 9.81;
      appliedNotes.push('Terra ($g = 9.81\\,\\text{m/s}^2$)');
    }

    if (/sem atrito|atrito zero|zera.*atrito/.test(norm)) {
      patch.muStatic = 0;
      patch.muKinetic = 0;
      appliedNotes.push('sem atrito ($\\mu = 0$)');
    } else if (/\bgelo\b/.test(norm)) {
      patch.muStatic = 0.05;
      patch.muKinetic = 0.03;
      appliedNotes.push('superfície de gelo');
    } else if (/\bmadeira\b/.test(norm)) {
      patch.muStatic = 0.45;
      patch.muKinetic = 0.3;
      appliedNotes.push('madeira');
    } else if (/\baco\b/.test(norm)) {
      patch.muStatic = 0.3;
      patch.muKinetic = 0.2;
      appliedNotes.push('aço');
    } else if (/\bborracha\b/.test(norm)) {
      patch.muStatic = 0.85;
      patch.muKinetic = 0.65;
      appliedNotes.push('borracha');
    }

    if (/(desativ|tir|remov|sem).*polia/.test(norm)) {
      patch.pulleyEnabled = false;
      appliedNotes.push('polia desativada');
    } else if (/(ativ|coloc|poe|ponh|adicion|com).*polia|polia real|contrapeso/.test(norm)) {
      patch.pulleyEnabled = true;
      appliedNotes.push('polia ativada');
    }

    if (/polia real|com inercia/.test(norm)) {
      patch.pulleyEnabled = true;
      patch.realPulley = true;
      appliedNotes.push('polia real com inércia');
    } else if (/polia ideal/.test(norm)) {
      patch.pulleyEnabled = true;
      patch.realPulley = false;
      appliedNotes.push('polia ideal');
    }

    const angleVal = extractNumberAfter(norm, [
      /angulo\s*(?:de|=|:)?\s*(\d+(?:[.,]\d+)?)/,
      /(\d+(?:[.,]\d+)?)\s*(?:graus|°)/,
    ]);
    if (angleVal !== null) {
      patch.angleDeg = clamp(angleVal, 0, 85);
      appliedNotes.push(`$\\theta = ${patch.angleDeg}^\\circ$`);
    }

    const m2Val = extractNumberAfter(norm, [
      /(?:m2|contrapeso)\s*(?:de|=|:|com)?\s*(\d+(?:[.,]\d+)?)\s*(?:kg)?/,
    ]);
    if (m2Val !== null) {
      patch.pulleyEnabled = true;
      patch.mass2 = clamp(m2Val, 0.1, 50);
      appliedNotes.push(`$m_2 = ${patch.mass2}\\,\\text{kg}$`);
    }

    const m1Val = extractNumberAfter(norm, [
      /(?:m1|bloco|massa)\s*(?:de|=|:|com)?\s*(\d+(?:[.,]\d+)?)\s*(?:kg)?/,
    ]);
    if (m1Val !== null && m2Val === null) {
      patch.mass1 = clamp(m1Val, 0.1, 50);
      appliedNotes.push(`$m_1 = ${patch.mass1}\\,\\text{kg}$`);
    }

    if (/(equilibra|deixa.*equilibrio|coloca.*equilibrio)/.test(norm)) {
      if (params.pulleyEnabled || patch.pulleyEnabled) {
        const theta = degToRad(patch.angleDeg ?? params.angleDeg);
        const m1 = patch.mass1 ?? params.mass1;
        const m2Eq = Math.round(clamp(m1 * Math.sin(theta), 0.1, 50) * 10) / 10;
        patch.pulleyEnabled = true;
        patch.mass2 = m2Eq;
        appliedNotes.push(`contrapeso de equilíbrio $m_2 = ${m2Eq}\\,\\text{kg}$`);
      } else {
        const muS = Math.max(0.15, patch.muStatic ?? params.muStatic);
        const eqAngle = Math.max(5, Math.floor((Math.atan(muS) * 180) / Math.PI) - 2);
        patch.muStatic = muS;
        patch.angleDeg = eqAngle;
        appliedNotes.push(`ângulo de equilíbrio $\\theta = ${eqAngle}^\\circ$`);
      }
    }

    if (/\b(simular|simula|rodar|roda|iniciar|inicia|play)\b/.test(norm)) {
      playback = 'play';
    } else if (/\b(pausar|pausa|parar)\b|^para\s*(tudo|a simulacao|ai)?$/.test(norm)) {
      playback = 'pause';
    } else if (/\b(resetar|reset|reiniciar|reinicia)\b/.test(norm)) {
      playback = 'reset';
    }
  }

  const cleanPatch = sanitizeParamPatch(patch, params);
  if (cleanPatch || playback) {
    const summary = appliedNotes.length > 0 ? appliedNotes.join(', ') : 'comando executado';
    return {
      source: 'local',
      reply: `Pronto! Apliquei na simulação: ${summary}.${
        playback === 'play'
          ? ' Simulação iniciada!'
          : playback === 'reset'
            ? ' Simulação reiniciada.'
            : ''
      }`,
      actions: { params: cleanPatch, playback },
    };
  }

  // 2. Exact Physics Q&A about the current experiment
  // Critical angle to slide
  if (/angulo.*(minim|critic|escorreg|desliz|descer)|quando.*escorreg/.test(norm)) {
    if (!params.pulleyEnabled) {
      const critDeg = (Math.atan(params.muStatic) * 180) / Math.PI;
      return {
        source: 'local',
        reply:
          params.muStatic <= 0
            ? `Sem atrito ($\\mu_s = 0$), qualquer ângulo $\\theta > 0^\\circ$ já faz o bloco deslizar!`
            : `Sem polia, o bloco começa a deslizar quando $\\tan\\theta > \\mu_s$. Com $\\mu_s = ${params.muStatic.toFixed(
                2
              )}$, o ângulo crítico é $\\theta_c = \\arctan(${params.muStatic.toFixed(
                2
              )}) \\approx \\mathbf{${critDeg.toFixed(
                1
              )}^\\circ}$. Atualmente $\\theta = ${params.angleDeg.toFixed(1)}^\\circ$.`,
      };
    }
    const rad = degToRad(params.angleDeg);
    const m2Min = Math.max(0, params.mass1 * (Math.sin(rad) - params.muStatic * Math.cos(rad)));
    const m2Max = params.mass1 * (Math.sin(rad) + params.muStatic * Math.cos(rad));
    return {
      source: 'local',
      reply: `Com a polia ligada em $\\theta = ${params.angleDeg.toFixed(
        1
      )}^\\circ$, o sistema fica em equilíbrio se $${m2Min.toFixed(2)}\\,\\text{kg} \\le m_2 \\le ${m2Max.toFixed(
        2
      )}\\,\\text{kg}$. Acima de $${m2Max.toFixed(
        2
      )}\\,\\text{kg}$ ele sobe; abaixo de $${m2Min.toFixed(2)}\\,\\text{kg}$ ele desce.`,
    };
  }

  // Counterweight mass needed to lift or balance
  if (/(massa|m2|contrapeso).*(subir|equilib|vencer|levantar)/.test(norm)) {
    const rad = degToRad(params.angleDeg);
    const m2Lift = params.mass1 * (Math.sin(rad) + params.muStatic * Math.cos(rad));
    const m2Hold = Math.max(0, params.mass1 * (Math.sin(rad) - params.muStatic * Math.cos(rad)));
    return {
      source: 'local',
      reply: `Para $\\theta = ${params.angleDeg.toFixed(1)}^\\circ$, $m_1 = ${params.mass1.toFixed(
        1
      )}\\,\\text{kg}$ e $\\mu_s = ${params.muStatic.toFixed(2)}$: você precisa de $m_2 > \\mathbf{${m2Lift.toFixed(
        2
      )}\\,\\text{kg}}$ para puxar $m_1$ rampa acima, e $m_2 \\ge ${m2Hold.toFixed(
        2
      )}\\,\\text{kg}$ para impedir que ele desça.`,
    };
  }

  // Tension / Real pulley question
  if (/tracao|t1|t2|polia real|inercia/.test(norm)) {
    if (!params.pulleyEnabled) {
      return {
        source: 'local',
        reply: `A polia está desativada no momento ($T = 0\\,\\text{N}$). Ative **Polia & Contrapeso** no painel direito ou me peça *"ativa a polia com 6 kg"*!`,
      };
    }
    if (params.realPulley) {
      return {
        source: 'local',
        reply: `Na **polia real**, a rotação exige torque líquido: $(T_2 - T_1)R = I\\alpha$. Por isso $T_1 = ${forces.tension1.toFixed(
          1
        )}\\,\\text{N}$ e $T_2 = ${forces.tension2.toFixed(
          1
        )}\\,\\text{N}$ são diferentes quando há aceleração ($a = ${forces.acceleration.toFixed(
          2
        )}\\,\\text{m/s}^2$).`,
      };
    }
    return {
      source: 'local',
      reply: `Na **polia ideal** (sem massa nem atrito no eixo), a tração é igual nos dois lados da corda: $T = m_2(g - a) = \\mathbf{${forces.tension1.toFixed(
        1
      )}\\,\\text{N}}$. Quer ver $T_1 \\ne T_2$? Me peça *"ativa polia real"*!`,
    };
  }

  // Energy question
  if (/energia|conserva|batente|calor/.test(norm)) {
    return {
      source: 'local',
      reply: `Agora o sistema tem $E_c = ${forces.kineticTotal.toFixed(
        1
      )}\\,\\text{J}$ (movimento), $E_p = ${forces.potentialTotal.toFixed(
        1
      )}\\,\\text{J}$ (altura), $E_{\\text{atrito}} = ${state.frictionEnergyLoss.toFixed(
        1
      )}\\,\\text{J}$ dissipada em calor e $E_{\\text{batente}} = ${state.impactEnergyLoss.toFixed(
        1
      )}\\,\\text{J}$ absorvida no fim da rampa. A soma fecha exatamente em $E_0 = ${state.initialMechanicalEnergy.toFixed(
        1
      )}\\,\\text{J}$.`,
    };
  }

  // Challenge / Exercise generator
  if (/desafio|exercicio|pergunta|quiz/.test(norm)) {
    const critDeg = (Math.atan(Math.max(0.2, params.muStatic)) * 180) / Math.PI;
    return {
      source: 'local',
      reply: `**Mini-desafio:** com $\\mu_s = ${params.muStatic.toFixed(
        2
      )}$ e sem polia, tente ajustar o ângulo $\\theta$ para encontrar o exato limite em que o bloco começa a escorregar! (Dica: calcule $\\theta_c = \\arctan(\\mu_s) \\approx ${critDeg.toFixed(
        1
      )}^\\circ$ e teste no slider!)`,
    };
  }

  // Default: Explain exactly what is happening right now in the simulation!
  if (forces.status === 'static_equilibrium') {
    return {
      source: 'local',
      reply: `O sistema está em **equilíbrio estático** ($a = 0$): a força motriz ($|F_{\\text{motriz}}| = ${Math.abs(
        forces.drivingForce
      ).toFixed(1)}\\,\\text{N}$) não supera o atrito estático máximo ($f_{s,\\text{máx}} = ${forces.maxStaticFriction.toFixed(
        1
      )}\\,\\text{N}$). Experimente aumentar $\\theta$, diminuir $\\mu_s$ ou ativar a polia!`,
    };
  }

  if (forces.status === 'at_bottom' || forces.status === 'at_top') {
    return {
      source: 'local',
      reply: `O bloco $m_1$ encostou no batente ${
        forces.status === 'at_bottom' ? 'inferior ($s = 0$)' : 'superior ($s = L$)'
      }. Você pode arrastar $m_1$ com o mouse pela rampa ou clicar em **Reiniciar** para soltar novamente!`,
    };
  }

  const dirText = forces.status === 'moving_up' ? 'subindo a rampa' : 'descendo a rampa';
  return {
    source: 'local',
    reply: `Neste cenário, $m_1$ está **${dirText}** com aceleração $a = ${forces.acceleration.toFixed(
      2
    )}\\,\\text{m/s}^2$, pois $|F_{\\text{motriz}}| = ${Math.abs(
      forces.drivingForce
    ).toFixed(1)}\\,\\text{N}$ vence o atrito ($f_k = ${forces.kineticFrictionMag.toFixed(
      1
    )}\\,\\text{N}$). Você pode me perguntar *"qual ângulo faz escorregar?"* ou pedir *"coloca na Lua com gelo e polia de 8 kg"*!`,
  };
}
