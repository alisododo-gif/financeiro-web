-- Remove tabelas que o sistema de Clientes e Vencimentos não usa mais.
-- Para se alguma tabela ainda tiver registros.
DO $migration$
DECLARE t text; n bigint; def text; f record;
BEGIN
 FOREACH t IN ARRAY ARRAY['public.contas_receber','public.metas','public.orcamentos','financeiropro_operacoes.telegram_daily_alerts','financeiropro_operacoes.signup_limits'] LOOP
  EXECUTE 'SELECT count(*) FROM '||t INTO n;
  IF n<>0 THEN RAISE EXCEPTION 'A tabela % ainda tem % registros',t,n; END IF;
 END LOOP;
 -- Exclusão de usuário: deixa de contar e apagar nas tabelas removidas.
 def=replace(pg_get_functiondef('public.fp_admin_excluir_usuario_v1(bigint,bigint,text,boolean,boolean,text)'::regprocedure),chr(13),'');
 def=regexp_replace(def,'[^\n]*(public\.contas_receber|public\.metas|public\.orcamentos|telegram_daily_alerts)[^\n]*\n','','g');
 EXECUTE def;
 -- Operações: as tabelas removidas deixam de ser aceitas.
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='financeiropro_operacoes' AND p.proname='financeiro_core_v1' LOOP
  def=replace(pg_get_functiondef(f.oid),chr(13),'');
  def=replace(def,$q$'movimentacoes','contas_receber','metas','orcamentos','clientes'$q$,$q$'movimentacoes','clientes'$q$);
  def=regexp_replace(def,$q$\n\s*ELSIF p_tabela='contas_receber'[^\n]*\n[^\n]*\n[^\n]*FROM public\.contas_receber[^\n]*$q$,'');
  def=regexp_replace(def,$q$\n\s*WHEN '(contas_receber|metas|orcamentos)' THEN allowed[^\n]*$q$,'','g');
  IF def LIKE '%public.contas_receber%' OR def LIKE $q$%'contas_receber','metas'%$q$ THEN RAISE EXCEPTION 'Função de operações diferente do esperado'; END IF;
  EXECUTE def;
 END LOOP;
 -- Limpeza semanal e funções que só serviam ao robô e ao cadastro público.
 IF EXISTS(SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
  EXECUTE $q$SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname='fp-temporary-state-cleanup'$q$;
 END IF;
 FOR f IN SELECT p.oid::regprocedure::text AS name FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace
  WHERE (s.nspname='public' AND p.proname IN ('fp_telegram_daily_claim_v1','fp_telegram_daily_claim_v2','fp_telegram_daily_finish_v2','fp_delivery_status_v1','fp_signup_pending'))
     OR (s.nspname='financeiropro_operacoes' AND p.proname='expire_runtime_state_v1') LOOP
  EXECUTE 'DROP FUNCTION '||f.name;
 END LOOP;
 -- Não há mais período de teste.
 def=replace(pg_get_functiondef('public.fp_access_v1(bigint,text)'::regprocedure),chr(13),'');
 def=replace(def,'Seu teste de 7 dias terminou. Entre em contato para contratar. Após confirmar o pagamento, o administrador liberará seu acesso.','Seu acesso terminou. Entre em contato com o administrador.');
 EXECUTE def;
END $migration$;
DROP VIEW IF EXISTS public.recebimentos_hoje;
DROP TABLE public.contas_receber, public.metas, public.orcamentos, financeiropro_operacoes.telegram_daily_alerts, financeiropro_operacoes.signup_limits;
