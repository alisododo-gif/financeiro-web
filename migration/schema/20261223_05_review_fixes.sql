-- "Amanhã" segue o fuso de Cuiabá, como o resto do sistema: antes virava às 23h locais.
DO $do$
DECLARE f regprocedure;
BEGIN
 FOREACH f IN ARRAY ARRAY['public.fp_cobrar_lista_v1(text)','public.fp_cobrar_enviada_v1(text,text)','public.fp_cobrancas_v1(bigint)']::regprocedure[] LOOP
  EXECUTE replace(pg_get_functiondef(f),'America/Sao_Paulo','America/Cuiaba');
 END LOOP;
 EXECUTE 'CREATE OR REPLACE VIEW public.clientes_cobrar_amanha WITH (security_invoker=true) AS '||replace(pg_get_viewdef('public.clientes_cobrar_amanha'::regclass),'America/Sao_Paulo','America/Cuiaba');
 -- Ajustar os módulos de um usuário suspenso não pode reativá-lo; só liberar o acesso de propósito.
 EXECUTE replace(pg_get_functiondef('public.fp_access_admin_v1(bigint,text,bigint,jsonb)'::regprocedure),'IF mode_value=''licensed'' THEN UPDATE','IF p_dados ? ''mode'' AND mode_value=''licensed'' THEN UPDATE');
END $do$;
