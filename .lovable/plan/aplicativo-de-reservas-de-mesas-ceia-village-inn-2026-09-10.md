# Aplicativo de Reservas de Mesas — Ceia Village Inn

Aplicativo completo em português, com todos os dados guardados no próprio computador (funciona sem internet depois de aberto) e a tela da TV sincronizando na hora com a tela do operador.

## Telas

**Início** — criar, selecionar, duplicar e encerrar uma ceia (nome, data, horário, salão). Mostra o último evento acessado.

**Painel** — indicadores ao vivo: apartamentos totais / alocados / pendentes, hóspedes totais / alocados / pendentes, mesas disponíveis / reservadas / bloqueadas, lugares ociosos. Atalhos para as pendências.

**Importador HITS** — envio do PDF "Hóspedes na casa" ou texto colado. Tela de conferência antes de gravar: apartamentos encontrados, hóspedes encontrados, registros com problema, com correção de nome, apartamento, titular e quantidade. A gravação mescla: adiciona novos, atualiza existentes, sinaliza sumidos e nunca apaga reservas. Um botão carrega o conjunto de exemplo com 68 apartamentos e 223 hóspedes para demonstração imediata.

**Hóspedes** — lista por apartamento com titular e acompanhantes, busca rápida por nome/apartamento, filtro por situação, e agrupamento de vários apartamentos da mesma família em uma seleção.

**Mapa do salão** — visualização e editor com zoom e arrasto:
- mesas redondas ou retangulares, 6 cadeiras por padrão, mais/menos cadeiras, rotação e numeração
- elementos do salão: palco, buffet, bares, banheiros, entradas/saídas, divisórias, textos livres, com trava contra movimento acidental
- cores: verde disponível, azul reservada, cinza indisponível, vermelho atenção
- reserva: escolher hóspede/apartamentos → escolher mesa(s) → validação de capacidade → confirmação bloqueando a mesa inteira; mover, cancelar e reimprimir

**TV (/tv)** — rota em tela cheia para o monitor HDMI: só mapa, números das mesas, legenda, nome do evento e mesas disponíveis. Sem menus, avisos ou dados pessoais. Atualiza no mesmo instante em que o operador confirma.

**Ticket** — modelo de bobina térmica 80mm com hotel, evento, número da mesa em destaque, responsável, apartamento(s), pessoas, código da reserva e data/hora. Botões de imprimir e reimprimir usando a janela de impressão do navegador.

## Regras aplicadas

Mesa confirmada fica bloqueada inteira; uma mesa nunca em duas reservas; vários apartamentos numa reserva; várias mesas numa reserva; bloqueio quando as pessoas passam das cadeiras; aviso (não bloqueio) quando sobram lugares.

## Detalhes técnicos

- Estado em armazenamento local do navegador (IndexedDB/localStorage) com camada de repositório; sincronização entre a janela do operador e a janela da TV via BroadcastChannel.
- Mapa em SVG com coordenadas escaláveis, zoom/pan e arrasto; mesmo componente renderiza operador (interativo) e TV (somente leitura, escala Full HD).
- Leitura do PDF no próprio navegador (pdfjs) + parser de texto compartilhado entre PDF e texto colado, agrupando por apartamento e Global.
- Impressão via `@media print` com largura 80mm, sem cabeçalhos do navegador.
- Exportar/importar cópia de segurança em arquivo JSON.
