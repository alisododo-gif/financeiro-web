-- Cobrança pelo link que já existe (clientes_cobrar_amanha): a consulta entrega todos os que ainda
-- não foram confirmados e o envio de volta no mesmo link confirma um cliente pelo telefone.
DROP FUNCTION public.fp_cobranca_proximo_v1(text),public.fp_cobranca_enviada_v1(text),public.fp_cobrancas_v1(bigint,text);
ALTER TABLE financeiropro_operacoes.cobrancas ADD COLUMN falhas integer NOT NULL DEFAULT 0;

-- O atalho para no primeiro erro: quem ficou no topo sem confirmação foi o que falhou e vai para o fim.
CREATE FUNCTION public.fp_cobrar_lista_v1(p_hash text) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
DECLARE dono integer=financeiropro_operacoes.dono_do_atalho_v1(p_hash); amanha date=(now() AT TIME ZONE 'America/Sao_Paulo')::date+1;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('fp-cobranca:'||dono::text,0));
 DELETE FROM financeiropro_operacoes.cobrancas WHERE usuario_id=dono AND vencimento<amanha-60;
 UPDATE financeiropro_operacoes.cobrancas SET falhas=falhas+1 WHERE usuario_id=dono AND vencimento=amanha AND cliente_id=(
  SELECT b.cliente_id FROM financeiropro_operacoes.cobrancas b JOIN public.clientes_cobrar_amanha v ON v.id=b.cliente_id AND v.usuario_id=dono AND v.data_vencimento=b.vencimento
  WHERE b.usuario_id=dono AND b.vencimento=amanha AND b.enviado_em IS NULL AND financeiropro_operacoes.telefone_br_v1(v.telefone) IS NOT NULL
  ORDER BY b.falhas,v.nome,v.id LIMIT 1);
 INSERT INTO financeiropro_operacoes.cobrancas(usuario_id,cliente_id,vencimento)
  SELECT dono,v.id,v.data_vencimento FROM public.clientes_cobrar_amanha v WHERE v.usuario_id=dono AND financeiropro_operacoes.telefone_br_v1(v.telefone) IS NOT NULL
  ON CONFLICT DO NOTHING;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('nome',v.nome,'telefone',financeiropro_operacoes.telefone_br_v1(v.telefone),'valor',v.valor) ORDER BY b.falhas,v.nome,v.id),'[]')
  FROM public.clientes_cobrar_amanha v JOIN financeiropro_operacoes.cobrancas b ON b.usuario_id=dono AND b.cliente_id=v.id AND b.vencimento=v.data_vencimento
  WHERE v.usuario_id=dono AND b.enviado_em IS NULL AND financeiropro_operacoes.telefone_br_v1(v.telefone) IS NOT NULL);
END $fn$;

CREATE FUNCTION public.fp_cobrar_enviada_v1(p_hash text,p_telefone text) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
DECLARE dono integer=financeiropro_operacoes.dono_do_atalho_v1(p_hash); amanha date=(now() AT TIME ZONE 'America/Sao_Paulo')::date+1; n integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('fp-cobranca:'||dono::text,0));
 UPDATE financeiropro_operacoes.cobrancas SET enviado_em=clock_timestamp() WHERE usuario_id=dono AND vencimento=amanha AND cliente_id=(
  SELECT b.cliente_id FROM financeiropro_operacoes.cobrancas b JOIN public.clientes c ON c.id=b.cliente_id AND c.usuario_id=dono
  WHERE b.usuario_id=dono AND b.vencimento=amanha AND b.enviado_em IS NULL AND financeiropro_operacoes.telefone_br_v1(c.telefone)=financeiropro_operacoes.telefone_br_v1(p_telefone)
  ORDER BY b.falhas,c.nome,c.id LIMIT 1);
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN jsonb_build_object('confirmado',n=1);
END $fn$;

-- Situação de quem vence amanhã, para a tela.
CREATE FUNCTION public.fp_cobrancas_v1(p_actor bigint) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $fn$
BEGIN
 IF NOT coalesce((public.fp_access_v1(p_actor,'clientes')->>'allowed')::boolean,false) THEN RAISE EXCEPTION 'Módulo Clientes bloqueado' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('nome',c.nome,'situacao',CASE
   WHEN b.enviado_em IS NOT NULL THEN 'enviada' WHEN financeiropro_operacoes.telefone_br_v1(c.telefone) IS NULL THEN 'telefone'
   WHEN b.tentado_em IS NOT NULL THEN 'sem_confirmacao' ELSE 'na_fila' END) ORDER BY c.nome,c.id),'[]')
  FROM public.clientes c LEFT JOIN financeiropro_operacoes.cobrancas b ON b.usuario_id=c.usuario_id AND b.cliente_id=c.id AND b.vencimento=c.data_vencimento
  WHERE c.usuario_id=p_actor AND c.data_vencimento=(now() AT TIME ZONE 'America/Sao_Paulo')::date+1);
END $fn$;

REVOKE ALL ON FUNCTION public.fp_cobrar_lista_v1(text),public.fp_cobrar_enviada_v1(text,text),public.fp_cobrancas_v1(bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fp_cobrar_lista_v1(text),public.fp_cobrar_enviada_v1(text,text),public.fp_cobrancas_v1(bigint) TO service_role;
NOTIFY pgrst,'reload schema';
