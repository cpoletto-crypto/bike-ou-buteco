# Bike ou Buteco

App pessoal de previsão do tempo com uma pergunta só: **dá pra pedalar hoje?**
Dados do [Open-Meteo](https://open-meteo.com) (grátis, sem chave, uso pessoal).
Vite + TypeScript, sem framework, PWA instalável, hospedado no GitHub Pages.

## Rodando local

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # testes da lógica de decisão (Vitest)
npm run typecheck    # tsc --noEmit
npm run build        # ícones + typecheck + bundle em dist/
npm run preview      # serve o dist/
npm run check:live   # bate no Open-Meteo e confere os dados de Pomerode
```

## Como a decisão funciona

Cada **saída** é uma janela (padrão: 6h–8h todo dia, 17h–19h de seg a sex).
Cinco critérios olham as horas dentro da janela e dão uma nota —
`ok`, `fronteira` ou `estourado`:

| critério | ok | fronteira | estourado |
| --- | --- | --- | --- |
| chuva (prob. máx.) | < 30% | 30–50% | ≥ 50% |
| chuva (soma na janela) | < 0,5 mm | 0,5–2 mm | ≥ 2 mm |
| rajada máxima | < 35 km/h | 35–45 km/h | ≥ 45 km/h |
| sensação térmica | 10–32 °C | até 3 °C fora | mais de 3 °C fora |
| luz | janela inteira clara | até 30 min no escuro | mais que isso |
| pista (chuva nas 6h anteriores) | < 0,5 mm | 0,5–4 mm | ≥ 4 mm |

**O pior critério manda:** tudo `ok` → **Bike!**; alguma `fronteira` →
**Bike, na coragem**; alguma `estourado` → **Buteco!**. A linha de motivo é a
do pior critério, com número e hora ("chuva de 60% a partir das 18h").
Janela fora do horizonte da previsão não ganha veredito — diz que não tem dado.

Todos os limites, horários, dias e durações são editáveis nas configurações e
ficam no `localStorage`.

## Estrutura

```
src/
  api/        cliente do Open-Meteo e tipos (1 chamada por atualização)
  domain/     decisão do pedal — funções puras, sem DOM
  state/      configurações, locais e cache (localStorage)
  ui/         render, seções e o gráfico em SVG
  format.ts   pt-BR: "17h", "6h30", vírgula decimal
art/
  bike.png        o desenho da bicicleta usado no ícone
scripts/
  gen-icons.mjs   monta os PNG do PWA a partir de art/bike.png
  check-live.ts   verificação com dados reais
```

### Trocar o desenho do ícone

Substitua `art/bike.png` e rode `npm run icons`. O script recorta a arte
pelo que não é fundo, pinta de branco e encaixa no ícone — não precisa
acertar margem nem tamanho. Vale qualquer PNG RGBA de 8 bits, quanto
maior melhor; o copo de chope é desenhado pelo próprio script.

O mesmo desenho vira `src/assets/bike-mark.png`, a máscara que o app usa
nos vereditos ("Bike!" e "Bike, na coragem"). Como é máscara, a cor vem do
CSS: o mesmo arquivo sai verde num lugar e âmbar no outro. Então trocar o
desenho troca o ícone do celular e os sinais dentro do app de uma vez.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub e mande este diretório para ele:

   ```bash
   git init && git add . && git commit -m "Bike ou Buteco"
   git branch -M main
   git remote add origin git@github.com:SEU-USUARIO/bike-ou-buteco.git
   git push -u origin main
   ```

2. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

3. Pronto. O workflow `.github/workflows/deploy.yml` roda a cada push na `main`:
   instala, roda os testes, faz o build com o `base` certo
   (`/<nome-do-repo>/`, ou `/` se o repo for `usuario.github.io`) e publica.

4. O endereço sai em **Actions → Publicar no GitHub Pages**, algo como
   `https://seu-usuario.github.io/bike-ou-buteco/`.

## Instalar na tela inicial

**Android / Chrome**

1. Abra o endereço no Chrome.
2. Menu **⋮ → Adicionar à tela inicial** (ou o aviso "Instalar app" que aparece sozinho).
3. Confirme. O ícone entra na gaveta de apps e abre em tela cheia, sem barra do navegador.

**iPhone / Safari** (tem que ser o Safari, não o Chrome)

1. Abra o endereço no Safari.
2. Botão **Compartilhar** (quadrado com a seta pra cima).
3. Role e toque em **Adicionar à Tela de Início** → **Adicionar**.

Depois de instalado, o app abre com o último dado guardado mesmo sem internet e
atualiza em segundo plano quando a rede volta.

## Termos de uso

Open-Meteo é gratuito para uso não comercial, com limite generoso de requisições.
O app faz **uma chamada por atualização** (abertura, botão de atualizar, ou volta
de foco com cache de mais de 15 min) e guarda a resposta no `localStorage` —
nada de polling.
