-- Fila de cobrança dos atalhos: entrega um cliente por vez e lembra quem já foi tentado,
-- para que a falha de um envio não impeça os seguintes.
CREATE TABLE financeiropro_operacoes.cobrancas(
 usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
 cliente_id bigint NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
 vencimento date NOT NULL,
 tentado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 enviado_em timestamptz,
 PRIMARY KEY(usuario_id,cliente_id,vencimento)
);
CREATE INDEX cobrancas_cliente_idx ON financeiropro_operacoes.cobrancas(cliente_id);
ALTER TABLE financeiropro_operacoes.cobrancas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON financeiropro_operacoes.cobrancas FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON financeiropro_operacoes.cobrancas TO service_role;

-- Telefone brasileiro com +55, ou nulo quando falta ou sobra dígito.
CREATE FUNCTION financeiropro_operacoes.telefone_br_v1(p_telefone text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $fn$
 SELECT CASE WHEN n ~ '^[1-9][1-9](9[0-9]{8}|[2-9][0-9]{7})$' THEN '+55'||n END
 FROM (SELECT CASE WHEN d ~ '^55[0-9]{10,11}$' THEN substr(d,3) ELSE d END n FROM (SELECT regexp_replace(coalesce(p_telefone,''),'[^0-9]','','g') d) a) b
$fn$;

CREATE FUNCTION financeiropro_operacoes.dono_do_atalho_v1(p_hash text) RETURNS integer LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $fn$
DECLARE dono integer;
BEGIN
 IF p_hash IS NOT NULL AND p_hash ~ '^[a-f0-9]{64}$' THEN
  SELECT k.usuario_id INTO dono FROM financeiropro_operacoes.shortcut_keys k JOIN public.usuarios u ON u.id=k.usuario_id WHERE k.token_hash=p_hash AND NOT k.revoked AND u.status='ativo';
 END IF;
 IF dono IS NULL THEN RAISE EXCEPTION 'Acesso inválido' USING ERRCODE='42501'; END IF;
 IF NOT coalesce((public.fp_access_v1(dono,'clientes')->>'allowed')::boolean,false) THEN RAISE EXCEPTION 'Módulo bloqueado' USING ERRCODE='42501'; END IF;
 RETURN dono;
END $fn$;

-- Próximo cliente ainda não tentado, já marcado como tentado. Lista vazia quando acabou.
CREATE FUNCTION public.fp_cobranca_proximo_v1(p_hash text) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
DECLARE dono integer=financeiropro_operacoes.dono_do_atalho_v1(p_hash); c record;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('fp-cobranca:'||dono::text,0));
 DELETE FROM financeiropro_operacoes.cobrancas WHERE usuario_id=dono AND vencimento<current_date-60;
 SELECT v.id,v.nome,v.valor,v.data_vencimento,financeiropro_operacoes.telefone_br_v1(v.telefone) fone INTO c
  FROM public.clientes_cobrar_amanha v
  WHERE v.usuario_id=dono AND financeiropro_operacoes.telefone_br_v1(v.telefone) IS NOT NULL
   AND NOT EXISTS(SELECT 1 FROM financeiropro_operacoes.cobrancas b WHERE b.usuario_id=dono AND b.cliente_id=v.id AND b.vencimento=v.data_vencimento)
  ORDER BY v.nome,v.id LIMIT 1;
 IF NOT FOUND THEN RETURN '[]'; END IF;
 INSERT INTO financeiropro_operacoes.cobrancas(usuario_id,cliente_id,vencimento) VALUES(dono,c.id,c.data_vencimento);
 RETURN jsonb_build_array(jsonb_build_object('nome',c.nome,'telefone',c.fone,'valor',c.valor));
END $fn$;

-- Chamado depois do envio: confirma o último cliente entregue.
CREATE FUNCTION public.fp_cobranca_enviada_v1(p_hash text) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
DECLARE dono integer=financeiropro_operacoes.dono_do_atalho_v1(p_hash); n integer;
BEGIN
 UPDATE financeiropro_operacoes.cobrancas b SET enviado_em=clock_timestamp()
  FROM (SELECT cliente_id,vencimento,tentado_em FROM financeiropro_operacoes.cobrancas WHERE usuario_id=dono ORDER BY tentado_em DESC LIMIT 1) u
  WHERE b.usuario_id=dono AND b.cliente_id=u.cliente_id AND b.vencimento=u.vencimento AND b.enviado_em IS NULL AND u.tentado_em>clock_timestamp()-interval '15 minutes';
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN jsonb_build_object('confirmado',n=1);
END $fn$;

-- Situação das cobranças de quem vence amanhã, para a tela.
CREATE FUNCTION public.fp_cobrancas_v1(p_actor bigint,p_acao text) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
DECLARE amanha date=(now() AT TIME ZONE 'America/Sao_Paulo')::date+1;
BEGIN
 IF NOT coalesce((public.fp_access_v1(p_actor,'clientes')->>'allowed')::boolean,false) THEN RAISE EXCEPTION 'Módulo Clientes bloqueado' USING ERRCODE='42501'; END IF;
 IF p_acao='recomecar' THEN
  DELETE FROM financeiropro_operacoes.cobrancas WHERE usuario_id=p_actor AND vencimento=amanha AND enviado_em IS NULL;
 ELSIF p_acao<>'listar' THEN RAISE EXCEPTION 'Ação inválida' USING ERRCODE='22023'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('nome',c.nome,'situacao',CASE
   WHEN b.enviado_em IS NOT NULL THEN 'enviada' WHEN b.tentado_em IS NOT NULL THEN 'sem_confirmacao'
   WHEN financeiropro_operacoes.telefone_br_v1(c.telefone) IS NULL THEN 'telefone' ELSE 'na_fila' END) ORDER BY c.nome,c.id),'[]')
  FROM public.clientes c LEFT JOIN financeiropro_operacoes.cobrancas b ON b.usuario_id=c.usuario_id AND b.cliente_id=c.id AND b.vencimento=c.data_vencimento
  WHERE c.usuario_id=p_actor AND c.data_vencimento=amanha);
END $fn$;

REVOKE ALL ON FUNCTION financeiropro_operacoes.telefone_br_v1(text),financeiropro_operacoes.dono_do_atalho_v1(text),public.fp_cobranca_proximo_v1(text),public.fp_cobranca_enviada_v1(text),public.fp_cobrancas_v1(bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION financeiropro_operacoes.telefone_br_v1(text),financeiropro_operacoes.dono_do_atalho_v1(text),public.fp_cobranca_proximo_v1(text),public.fp_cobranca_enviada_v1(text),public.fp_cobrancas_v1(bigint,text) TO service_role;
NOTIFY pgrst,'reload schema';
