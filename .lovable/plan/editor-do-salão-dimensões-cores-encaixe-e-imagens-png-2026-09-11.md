# Editor do Salão — dimensões, cores, encaixe e imagens PNG

Quatro novos recursos no editor, todos salvos junto com a ceia e refletidos na tela da TV.

## 1. Dimensões personalizáveis do salão

- Novo bloco "Dimensões do salão" no editor com campos de largura e altura (em pixels da planta), botões de mais/menos e valores rápidos.
- Limites de 1000 a 12000 de largura e 800 a 8000 de altura.
- O retângulo do salão, a moldura, o "Ajustar à tela" e o enquadramento da TV passam a usar esses valores em vez do tamanho fixo atual.
- Mesas e elementos fora da nova área continuam existindo; um aviso informa quantos ficaram para fora.

## 2. Cores editáveis

- Novo bloco "Cores do mapa" com seletores de cor para: fundo do salão, linhas da grade e as quatro cores de mesa (livre, reservada, alerta, indisponível).
- Cada cor tem um seletor visual e um campo de texto com o código, mais botão "Restaurar padrão".
- A legenda do editor, o mapa e a TV usam as cores escolhidas.

## 3. Modo de encaixe da grade

- Seletor com duas opções ao lado do controle de grade: **Centro da célula** e **Interseção das linhas**.
- Centro: posições encaixam no meio de cada quadrado (comportamento ideal para mesas redondas).
- Interseção: posições encaixam nos vértices (comportamento atual).
- Vale para arrasto, gerador de matriz e alinhamento em lote.

## 4. Upload de elementos em PNG

- Botão "+ Imagem PNG" abre o seletor de arquivos (PNG e JPG).
- A imagem vira um elemento do mapa com arrastar, redimensionar, girar, travar, duplicar e excluir, como os demais.
- Botão "Manter proporção" ao redimensionar e controle de opacidade (útil para plantas baixas de fundo).
- Aparece igualmente na TV.

## Notas técnicas

- `DadosEvento` ganha `config` opcional: `largura`, `altura`, `corFundo`, `corGrade`, `cores` (4 status) e `snapModo`. Valores ausentes caem nos padrões atuais, então ceias já criadas continuam funcionando.
- `MapaSalao` deixa de importar `LARGURA`/`ALTURA` fixos e passa a ler as dimensões e cores da configuração; `statusMesa` continua igual, só a paleta é parametrizada.
- Novo tipo de elemento `imagem` em `TipoElemento`, com campos `imagemId` e `opacidade`.
- As imagens não cabem no armazenamento comum do navegador em volume, então ficam em IndexedDB (`src/lib/imagens.ts`), com redimensionamento automático para no máximo 1600px no maior lado antes de gravar; o mapa só guarda o identificador. As imagens são lidas nas duas janelas (editor e TV) a partir do mesmo banco local.
- A exportação de backup passa a incluir as imagens em base64 para não perder nada ao restaurar em outro computador.
- Undo/redo já cobre mesas e elementos; as novas ações de imagem entram no mesmo histórico. Alterações de dimensão e cores do salão não entram no histórico (são configuração, não layout).
