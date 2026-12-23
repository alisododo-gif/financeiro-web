-- Quem falhou vai mesmo para o último lugar, ainda que outro cliente já tenha mais tentativas.
DO $migration$
DECLARE def text=replace(pg_get_functiondef('public.fp_cobrar_lista_v1(text)'::regprocedure),chr(13),''); novo text;
BEGIN
 novo=replace(def,'SET falhas=falhas+1 WHERE','SET falhas=(SELECT max(m.falhas)+1 FROM financeiropro_operacoes.cobrancas m WHERE m.usuario_id=dono AND m.vencimento=amanha) WHERE');
 IF novo=def THEN RAISE EXCEPTION 'Função de cobranças diferente do esperado'; END IF;
 EXECUTE novo;
END $migration$;
