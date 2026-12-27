# Atelier · Gestão de salão (Etapa 1)

## Configurar
1. Crie um projeto em supabase.com.
2. No **SQL Editor**, execute `supabase/migrations/0001_schema.sql` (uma única vez, em projeto novo) e depois `0002_agenda.sql` , `0003_mensagens.sql` , `0004_liberacao.sql` , `0005_usuarios.sql` , `0006_estoque_comissoes.sql` e `0007_relatorios_marketing.sql`.
3. Em **Authentication > URL Configuration**, informe a URL do app em *Site URL* e *Redirect URLs*.
4. Copie `.env.example` para `.env` e preencha a URL e a chave **anon/publishable**. Nunca use a `service_role`.
5. `npm install && npm run dev`

## Publicar
Envie ao GitHub, importe na Vercel (ou Netlify: build `npm run build`, pasta `dist`) e cadastre as duas variáveis de ambiente.
No iPhone: abra no Safari > Compartilhar > **Adicionar à Tela de Início**.

## Situação
- Pronto: banco completo com RLS, autenticação, criação do salão, navegação, início, identidade visual, dados do salão, PWA.
- Pronto (Etapa 2): agenda, clientes, profissionais, serviços. Rode `0002_agenda.sql` antes de usar.
- Etapa 3: financeiro, comissões, produtos e estoque.
- Etapa 4: relatórios, marketing, demais configurações (horários, feriados, políticas, usuários e permissões).
- Etapa 5: revisão, testes, segurança, instalação.

## Testes de segurança
Em um Postgres vazio (15+): `supabase/tests/stubs.sql`, as migrações, `rls_test.sql` e `agenda_test.sql`.

## Pendências conhecidas
- Controle de saldo de sessões de pacotes, comissões (Etapa 3) e permissões/usuários (Etapa 4).

## Tornar-se administradora
```sql
insert into platform_admins select id from auth.users where lower(email) = lower('seu@email.com') on conflict do nothing;
```
