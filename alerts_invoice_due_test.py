"""Invoice due month, independent deliveries and postponed incomplete alerts. Synthetic data only."""
import importlib.util
import sys
import types
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from bot_flows import FinanceFlow, invoice_due_date
from bot_flows_test import MemoryRepository
from daily_alerts import build_daily_alerts
from delivery_queue import deliver_daily

CREDIT={'usuario_id':1,'tipo':'Despesa','cartao_id':20,'forma_pagamento':'Cartão de Crédito','pago':False,'_versao':'v'}

class InvoiceDueTests(unittest.TestCase):
    def setUp(self):
        clock=patch('bot_flows.today',return_value=date(2026,11,2));clock.start();self.addCleanup(clock.stop)
        self.repo=MemoryRepository();self.repo.data['cartoes'][0].update(dia_fechamento=25,dia_vencimento=5)
        self.repo.data['movimentacoes']=[dict(CREDIT,id=1,valor=40,data='2026-10-10',mes_fatura='10/2026',descricao='Outubro'),dict(CREDIT,id=2,valor=70,data='2026-10-26',mes_fatura='11/2026',descricao='Novembro')]
        self.flow=FinanceFlow(self.repo)
    def click(self,screen,label):
        return self.flow.callback(100,next(v for _,buttons in [('',screen.buttons)]+screen.cards for text,v in buttons if label in text))
    def test_due_date_rolls_over_only_when_due_precedes_closing(self):
        due=lambda closing,day,month:invoice_due_date({'dia_fechamento':closing,'dia_vencimento':day},month).isoformat()
        self.assertEqual(due(25,5,'2026-10'),'2026-11-05')
        self.assertEqual(due(25,5,'2026-12'),'2027-01-05')
        self.assertEqual(due(10,20,'2026-10'),'2026-10-20')
        self.assertEqual(due(10,10,'2026-10'),'2026-10-10')
        self.assertEqual(due(31,30,'2027-01'),'2027-02-28')
    def test_due_screen_lists_and_pays_the_invoice_that_is_due_that_month(self):
        screen=self.flow.enter(100,'vencimentos');text='\n'.join(t for t,_ in screen.cards)
        self.assertIn('05/11/2026',text);self.assertIn('R$ 40,00',text);self.assertNotIn('R$ 70,00',text)
        screen=self.click(screen,'Pagar fatura');self.assertIn('10/2026',screen.text)
        screen=self.click(screen,'Confirmar pagamento')
        self.assertEqual(self.repo.commands[-1][1]['dados'],{'competencia':'10/2026'})
        self.assertIn('Vencimentos · 11/2026',screen.text)
    def test_cancelling_or_leaving_returns_to_the_viewed_month(self):
        screen=self.click(self.flow.enter(100,'vencimentos'),'Ver fatura')
        self.assertIn('Fatura 10/2026',screen.text);self.assertIn('05/11/2026',screen.text)
        self.click(screen,'Menu / cancelar');self.assertEqual(self.flow.sessions[100].month,'2026-11')
    def test_card_list_keeps_invoice_month_and_shows_real_due_date(self):
        screen=self.flow.enter(100,'cartoes')
        self.assertIn('05/12/2026',screen.cards[0][0]);self.assertIn('R$ 70,00',screen.cards[0][0])

class DeliveryIsolationTests(unittest.IsolatedAsyncioTestCase):
    def db(self,broken):
        def rpc(name,payload):
            def execute():
                if broken(name,payload): raise ConnectionError()
                return SimpleNamespace(data=True)
            return SimpleNamespace(execute=execute)
        return SimpleNamespace(rpc=rpc)
    async def run_delivery(self,broken):
        bot=SimpleNamespace(send_message=AsyncMock(return_value=SimpleNamespace(message_id=1)))
        result=await deliver_daily(self.db(broken),bot,[(i,i*10,'x') for i in range(1,6)],sleep=AsyncMock())
        return result,[c.kwargs['chat_id'] for c in bot.send_message.await_args_list]
    async def test_one_failing_owner_does_not_stop_the_others(self):
        result,sent=await self.run_delivery(lambda name,p:p['p_usuario']==2)
        self.assertEqual((result,sent),([2],[10,30,40,50]))
    async def test_failure_after_sending_never_sends_twice(self):
        result,sent=await self.run_delivery(lambda name,p:'finish' in name)
        self.assertEqual((result,sent),([],[10,20,30,40,50]))
    async def test_momentary_failure_is_retried(self):
        failures=[1]
        result,sent=await self.run_delivery(lambda name,p:bool(failures and failures.pop()))
        self.assertEqual((result,len(sent)),([],5))

class PostponedAlertTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        fakes={'dotenv':types.SimpleNamespace(load_dotenv=lambda:None),'supabase':types.SimpleNamespace(Client=object,create_client=MagicMock()),
               'telegram':types.SimpleNamespace(Bot=MagicMock()),'pytz':types.SimpleNamespace(timezone=lambda name:__import__('zoneinfo').ZoneInfo(name))}
        spec=importlib.util.spec_from_file_location('lembrete_test',Path(__file__).parent/'lembrete_boletos.py')
        self.module=importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules,fakes): spec.loader.exec_module(self.module)
        self.deliver=AsyncMock(return_value=[])
    async def run_job(self,views,attempt=None):
        queue=MagicMock();context=SimpleNamespace(bot=object(),job=SimpleNamespace(data=attempt),job_queue=queue)
        with patch.object(self.module,'consultar_view',side_effect=lambda view,flag:views[view]),patch('delivery_queue.deliver_daily',self.deliver):
            await self.module.processar_e_enviar_alertas(context)
        return queue
    views={'movimentacoes_hoje':None,'faturas_vencendo_hoje':[{'usuario_id':1,'telegram_id':10,'nome_cartao':'Cartão'}],'recebimentos_hoje':[]}
    async def test_incomplete_summary_is_postponed(self):
        queue=await self.run_job(self.views);self.deliver.assert_not_awaited()
        self.assertEqual(queue.run_once.call_args.kwargs['data'],2)
    async def test_last_attempt_sends_and_names_the_missing_section(self):
        queue=await self.run_job(self.views,4);queue.run_once.assert_not_called()
        self.assertIn('não foi possível consultar boletos',self.deliver.await_args.args[2][0][2])
    async def test_complete_summary_is_sent_once_and_unreserved_owners_are_retried(self):
        views=dict(self.views,movimentacoes_hoje=[])
        queue=await self.run_job(views);self.deliver.assert_awaited_once();queue.run_once.assert_not_called()
        self.deliver.return_value=[1];queue=await self.run_job(views);queue.run_once.assert_called_once()
    def test_query_failure_is_distinct_from_no_records(self):
        self.module.supabase.table.side_effect=ConnectionError()
        self.assertIsNone(self.module.consultar_view('movimentacoes_hoje'))

if __name__=='__main__': unittest.main()
