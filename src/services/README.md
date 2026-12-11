# services/

Reservado para a **Fase 3** (Supabase): autenticação, ocorrências em tempo real
(Realtime), dossiês e canal de rádio persistido.

Sugestão de estrutura:

- `supabaseClient.ts` — instância única do client
- `incidents.ts` — CRUD + subscription de ocorrências
- `radio.ts` — canal Realtime para o chat tático
