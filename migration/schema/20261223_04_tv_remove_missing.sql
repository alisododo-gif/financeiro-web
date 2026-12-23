-- Importação de TV: exclui os clientes que saíram do painel e guarda uma cópia por 180 dias.
CREATE TABLE financeiropro_operacoes.clientes_tv_excluidos(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
 dados jsonb NOT NULL,
 excluido_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX clientes_tv_excluidos_usuario_idx ON financeiropro_operacoes.clientes_tv_excluidos(usuario_id,excluido_em);
ALTER TABLE financeiropro_operacoes.clientes_tv_excluidos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON financeiropro_operacoes.clientes_tv_excluidos FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON financeiropro_operacoes.clientes_tv_excluidos TO service_role;

CREATE FUNCTION public.fp_clientes_tv_v2(p_usuario bigint,p_registros jsonb,p_excluir text[],p_aplicar boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
DECLARE result jsonb='{"novos":0,"atualizados":0,"inalterados":0,"total":0}'; total integer; n integer; pedidos integer=cardinality(p_excluir);
BEGIN
 IF NOT public.fp_tv_habilitado_v1(p_usuario) THEN RAISE EXCEPTION 'Integração exclusiva do proprietário' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.usuarios WHERE id=p_usuario AND status='ativo') OR NOT coalesce((public.fp_access_v1(p_usuario,'clientes')->>'allowed')::boolean,false) THEN RAISE EXCEPTION 'Módulo sem acesso' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_registros) IS DISTINCT FROM 'array' OR pedidos IS NULL OR pedidos>2000 OR jsonb_array_length(p_registros)+pedidos=0 OR array_position(p_excluir,NULL) IS NOT NULL
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_registros) r WHERE r->>'origem_id'=ANY(p_excluir)) THEN RAISE EXCEPTION 'Importação inválida'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('fp-owner:'||p_usuario::text,0));
 SELECT count(*),count(*) FILTER(WHERE referencia_tv->>'id'=ANY(p_excluir)) INTO total,n FROM public.clientes WHERE usuario_id=p_usuario AND referencia_tv->>'origem'='painel.newbr.top';
 -- Sumiço de mais da metade é sinal de leitura errada, não de clientes que saíram.
 IF n>3 AND n*2>total THEN RAISE EXCEPTION 'Exclusões demais para uma importação'; END IF;
 IF p_aplicar AND n>0 THEN
  DELETE FROM financeiropro_operacoes.clientes_tv_excluidos WHERE usuario_id=p_usuario AND excluido_em<now()-interval '180 days';
  WITH gone AS (DELETE FROM public.clientes c WHERE c.usuario_id=p_usuario AND c.referencia_tv->>'origem'='painel.newbr.top' AND c.referencia_tv->>'id'=ANY(p_excluir) RETURNING to_jsonb(c) d)
  INSERT INTO financeiropro_operacoes.clientes_tv_excluidos(usuario_id,dados) SELECT p_usuario,d FROM gone;
 END IF;
 IF jsonb_array_length(p_registros)>0 THEN result=public.fp_clientes_tv_v1(p_usuario,p_registros,p_aplicar); END IF;
 RETURN result||jsonb_build_object('excluidos',n,'aplicado',p_aplicar);
END $fn$;
REVOKE ALL ON FUNCTION public.fp_clientes_tv_v2(bigint,jsonb,text[],boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fp_clientes_tv_v2(bigint,jsonb,text[],boolean) TO service_role;
NOTIFY pgrst,'reload schema';
