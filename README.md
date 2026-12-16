# Uma Plataforma para a Gestão de Cursinhos Populares

Plataforma web de gestão administrativa e acadêmica para cursinhos populares, desenvolvida em parceria com o Cursinho Popular da FFLCH (USP). Ela reúne em um só lugar tarefas que costumam ser feitas com planilhas, grupos de mensagem e controles manuais.

O projeto é o Trabalho de Conclusão de Curso de Felipe Kaneshiro de Souza e Renan Ryu Kajihara no Bacharelado em Ciência da Computação do IME-USP, com orientação do Prof. Dr. Pedro Henrique Dias Valle.

**[Assista ao vídeo de demonstração](https://www.youtube.com/watch?v=vUpum87uSV8)**

## Funcionalidades

A plataforma tem dois perfis de acesso, gestão e professor.

- Cadastro de alunos, professores, turmas e disciplinas, com importação de alunos por planilha
- Disponibilidade semanal dos professores
- Geração automática da grade horária, revisada pela gestão antes de ser salva
- Agenda de aulas e eventos
- Registro de presença e relatórios de frequência
- Simulados e notas
- Ausências e substituições de professores

## Tecnologias

- **Frontend:** Next.js, React, TypeScript e Tailwind CSS
- **Backend:** Node.js, Express, TypeScript, Prisma e Zod
- **Banco de dados:** PostgreSQL
- **Testes:** Vitest e Supertest

## Estrutura do repositório

- `frontend/`: interface web
- `backend/`: API, organizada em um módulo por domínio (`src/modules/`), com o modelo de dados em `prisma/schema.prisma`
- `docs/`: histórias de usuário, modelagem e arquitetura, técnicas de IA e material de avaliação
- `.claude/`: skill e subagentes do Claude Code usados no desenvolvimento

## Como rodar

É preciso ter o [Node.js](https://nodejs.org/) 22.12 ou mais recente e o [Docker](https://www.docker.com/). Execute os comandos na raiz do repositório.

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Suba o banco de dados:

   ```bash
   docker compose up -d
   ```

3. Crie os arquivos de configuração a partir dos exemplos:

   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env.local
   ```

   Os valores dos exemplos já funcionam localmente. O envio de e-mails é opcional: sem `SENDGRID_API_KEY` e `EMAIL_FROM`, as mensagens não são enviadas, e o terminal mostra só o destinatário e o assunto.

4. Crie as tabelas do banco:

   ```bash
   npm exec -w backend -- prisma db push
   ```

5. Inicie o frontend e o backend:

   ```bash
   npm run dev
   ```

6. Abra http://localhost:3000/primeiro-acesso e crie a conta da gestão. Essa página só funciona enquanto não houver nenhuma conta de gestão.

A API fica em http://localhost:3333.

## Testes

Depois de concluir os passos 1 a 4, e com o banco de dados no ar, rode os testes do backend:

```bash
npm test -w backend
```

Eles usam um banco separado, o `tcc_test`, criado automaticamente.
