# Plano Inclinado • Simulador de Física

Simulador interativo 100% físico de plano inclinado com polia na quina superior e contrapeso pendurado, interface em estética **Liquid Glass** (temas escuro e claro) com cores vívidas e contrastantes, e painéis teóricos recolhíveis sob demanda.

## Recursos

- **Motor Físico Newtoniano Exato**: decomposição de forças ($P_1, P_{1x}, P_{1y}, N$), atrito estático e cinético com transição exata *stick-slip* (cruzamento por zero sem oscilação numérica), força externa opcional e conservação de energia validada por testes automatizados.
- **Polia Ideal e Polia Real**: alterne entre plano livre, polia ideal ($T_1 = T_2$) e polia real com massa, raio, momento de inércia ($I = \frac{1}{2}m_p R^2$ ou $m_p R^2$, exibindo $T_2 \ne T_1$ e rotação $\omega, \alpha$) e atrito no eixo.
- **Canvas Interativo em 60fps**: Diagrama de Corpo Livre ao vivo com vetores proporcionais, manipulação direta (arraste o bloco $m_1$ na rampa ou a quina para variar $\theta$) e presets de cenários, superfícies e planetas.
- **Interface Limpa (Divulgação Progressiva)**: gráficos em tempo real, equações passo a passo, balanço energético e opções avançadas iniciam recolhidos e podem ser expandidos com um clique.

## Desenvolvimento Local

```bash
npm install
npm run dev
```

## Testes e Build

```bash
npm test
npm run build
```

## Deploy Gratuito na Vercel (`vercel.app`)

1. Suba esta pasta para um repositório no GitHub, GitLab ou Bitbucket e importe-o em [vercel.com/new](https://vercel.com/new) (o projeto já inclui `vercel.json` configurado para Vite + API `/api/chat`).
2. **(Opcional — Tutor IA com Gemini Grátis, sem risco de cobrança):**
   - Acesse [aistudio.google.com/apikey](https://aistudio.google.com/apikey) e crie uma API Key **sem ativar Billing / cartão de crédito**.
   - No painel do seu projeto na Vercel, vá em **Settings → Environment Variables** e adicione `GEMINI_API_KEY` com sua chave.
   - Sem a chave (ou se a cota gratuita diária for atingida), o mini-chat continua funcionando automaticamente no **Modo Tutor Local**!
3. Ou faça deploy direto pelo terminal com:

```bash
npx vercel --prod
```
