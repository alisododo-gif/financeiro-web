-- A due day before the closing day belongs to the month after the invoice.
-- Same columns as the previous view; no stored record is changed.
CREATE OR REPLACE VIEW public.faturas_vencendo_hoje WITH (security_invoker=true) AS
 SELECT c.id AS cartao_id,c.nome_cartao,c.dia_vencimento,c.dia_fechamento,c.usuario_id,u.usuario AS nome_usuario,u.telegram_id,u.telefone
 FROM public.cartoes c LEFT JOIN public.usuarios u ON c.usuario_id=u.id
 WHERE least(c.dia_vencimento,extract(day FROM (date_trunc('month',CURRENT_TIMESTAMP AT TIME ZONE 'America/Cuiaba')+interval '1 month - 1 day'))) = extract(day FROM CURRENT_TIMESTAMP AT TIME ZONE 'America/Cuiaba')
 AND EXISTS(SELECT 1 FROM public.movimentacoes m WHERE m.usuario_id=c.usuario_id AND m.cartao_id=c.id AND m.tipo='Despesa' AND m.forma_pagamento='Cartão de Crédito'
  AND m.mes_fatura=to_char(date_trunc('month',CURRENT_TIMESTAMP AT TIME ZONE 'America/Cuiaba')-CASE WHEN c.dia_vencimento<c.dia_fechamento THEN interval '1 month' ELSE interval '0' END,'MM/YYYY')
  AND m.pago IS DISTINCT FROM true);
