import os,traceback,unittest
from unittest.mock import MagicMock,patch
import bot_telegram
from telegram.error import InvalidToken

GOOD='123456789:'+'a'*31+'WXYZ'

class TokenTest(unittest.TestCase):
    def test_removes_spaces_and_quotes(self):
        for raw in (GOOD,' '+GOOD+'\n','"'+GOOD+'"',"' "+GOOD+" '"):
            with patch.dict(os.environ,{'TELEGRAM_TOKEN':raw}):
                self.assertEqual(bot_telegram.telegram_token(),GOOD)
                self.assertEqual(os.environ['TELEGRAM_TOKEN'],GOOD)

    def test_incomplete_token_is_explained_without_showing_it(self):
        with patch.dict(os.environ,{'TELEGRAM_TOKEN':GOOD[:-1]}):
            with self.assertRaises(RuntimeError) as error:bot_telegram.telegram_token()
        self.assertIn('44 caracteres',str(error.exception))
        self.assertNotIn(GOOD[:-1],str(error.exception))

    def test_rejected_token_never_reaches_the_log(self):
        builder=MagicMock();app=builder.token.return_value.concurrent_updates.return_value.post_init.return_value.build.return_value
        app.run_polling.side_effect=InvalidToken('The token `'+GOOD+'` was rejected by the server.')
        env={'TELEGRAM_TOKEN':GOOD,'SUPABASE_URL':'https://example.invalid','SUPABASE_KEY':'sb_secret_teste'}
        fake=MagicMock()
        with patch.dict(os.environ,env),patch.object(bot_telegram,'ApplicationBuilder',return_value=builder),patch.object(bot_telegram,'create_client'),patch.object(bot_telegram,'install'),patch.dict('sys.modules',{'lembrete_boletos':fake}):
            try:bot_telegram.main()
            except RuntimeError:text=traceback.format_exc()
            else:self.fail('O erro deveria interromper o bot')
        self.assertNotIn(GOOD,text)
        self.assertIn('WXYZ',text)

if __name__=='__main__':
    unittest.main()
