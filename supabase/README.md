# Ativação do Supabase — Mesas_cenacon

Projeto: `zvakkfvzzwsolybhdgyi`. O app usa uma chave publishable, sem privilégios administrativos. Não coloque senha do banco, secret key ou service_role no código.

## 1. Criar banco e permissões

No painel do projeto, abra **SQL Editor → New query**, cole o conteúdo de `001_cenacon.sql` e execute **Run**. O script pode ser repetido sem apagar dados.

## 2. Criar os acessos

Em **Authentication → Users**, crie a conta **recepcao@vilageinn.com.br** com uma senha escolhida por você e contas individuais para os funcionários. Use a opção de criação direta e confirmação automática do usuário (Auto Confirm User). Não é necessário enviar senhas ao desenvolvedor.

O arquivo `002_liberar_usuario.sql` já está preenchido para essa conta da recepção. Para cada funcionário, altere `email_conta` e escolha `papel_conta`:

- `recepcao`: cria, edita e exclui eventos, reservas, hóspedes, mapas e imagens.
- `equipe`: consulta reservas e rotas; não grava dados no banco.

Execute o comando no SQL Editor. A conta só fica autorizada depois dessa etapa. Não existe cadastro público de acesso pelo app. Uma conta cadastrada no Auth sem a entrada em `cenacon_acessos` não lê os dados.

Para revogar o acesso, exclua a linha do usuário em `cenacon_acessos`. A consulta é revalidada a cada atualização; novos acessos ao banco são bloqueados pelas políticas.

## 3. Importar o salão existente

No mesmo navegador e no mesmo endereço da prévia onde o salão foi editado, salve antes uma cópia de segurança pela página Início. Clique em **Conectar equipe ao Supabase**, entre com a conta da recepção e clique em **Importar dados deste navegador**. Esse botão aparece somente para uma nuvem ainda não utilizada e com dados locais disponíveis.

A importação leva eventos, mesas, reservas, hóspedes, observações, cadeiras extras, configuração das rotas e PNGs usados pelo salão. A cópia local anterior é preservada. Se estiver em outro navegador/endereço, entre primeiro na prévia local e restaure a cópia contendo as imagens.

Aguarde **Conectado ao Supabase** antes de fechar. Os tickets só são liberados após confirmação do salvamento. Em falha ou conflito, baixe a cópia pendente antes de recarregar a nuvem; ela pode ser revisada/restaurada depois. A restauração de um backup substitui a lista de eventos, portanto deve ser feita apenas pela recepção quando essa substituição for desejada.

## 4. Testar e disponibilizar aos funcionários

Use uma janela anônima para entrar como equipe e verificar a busca por nome, quarto, mesa ou ticket. O resultado mostra observações/cadeiras extras e o botão para abrir a rota. A equipe só acessa as telas de consulta, rotas e TV.

A prévia `127.0.0.1:5174` serve para testar neste computador. Para os celulares, ainda é necessário publicar o app em uma URL HTTPS. O Supabase hospeda os dados e a autenticação; ele não publica automaticamente este site.

Depois de publicado, compartilhar a URL `/consulta` com a equipe. Cada funcionário entra com a própria conta. A recepção pode usar a mesma URL publicada, que evita depender do servidor de desenvolvimento do computador. A configuração padrão já aponta para este projeto. Variáveis opcionais de build: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Funcionamento e limites

- Atualização automática a cada 5 segundos, além de atualização ao voltar à janela. É necessário estar conectado à internet para consultar dados atualizados e confirmar reservas.
- O modo local fica disponível apenas na prévia de desenvolvimento em localhost. Na versão publicada o login é obrigatório.
- Eventos, mapas e reservas ficam num documento JSON versionado em `cenacon_estado`, com gravação atômica. Esse desenho atende à operação descrita: um computador de recepção e vários leitores. Há proteção por revisão contra sobrescritas concorrentes, mas não há mesclagem automática de duas edições conflitantes.
- Imagens enviadas ficam em um bucket privado, com nomes derivados do conteúdo. O fundo padrão e os ícones continuam sendo arquivos estáticos do app. Imagens antigas não são apagadas automaticamente para preservar backups.
- O guia HTML exportado continua sendo uma cópia offline apenas do mapa e das rotas; não inclui dados de hóspedes ou reservas.
- A sinalização amarela de seleção temporária continua compartilhada entre abas do mesmo navegador. As reservas confirmadas são compartilhadas via nuvem.
- Dados de consulta da nuvem ficam em memória e são limpos ao sair. O login é persistido pelo cliente oficial Supabase. Um rascunho pendente da recepção fica no armazenamento da sessão para recuperação após recarregar a aba.

## Validação realizada

SQL testado em PostgreSQL local em memória: execução repetida, RLS, acesso anônimo negado, funcionário sem escrita, imagens privadas, conflitos de revisão e repetição idempotente de gravações. Interface testada com duas sessões de navegador e respostas de API simuladas. A validação final contra o projeto real depende da execução do SQL e criação/liberação das contas no painel.
