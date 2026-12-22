# FinanceiroPro Web

Sistema com duas telas: **Clientes** e **Vencimentos**, com avisos pelo app Atalhos do iPhone. Em 22/12/2026 foram retirados os demais módulos, a página de apresentação e o bot do Telegram; o código anterior continua no histórico do Git.

- Sistema: https://financeiroproweb.pages.dev/
- Supabase: projeto `hkfyvhthfshnddduckjs`, conexão FinanceiroPro.
- Cloudflare Pages `financeiroproweb`: arquivos públicos estáticos e proxy para o Worker.
- Cloudflare Worker `financeiroproweb`: aplicação, sessão, autorizações e operações no banco.

O site tem publicação direta na Cloudflare (veja DEPLOYMENT.md).

## Testes

Node.js 22 ou superior. As dependências de teste são instaladas pelo lockfile:

```sh
npm ci
npm test
npm run build
```

Os testes usam dados sintéticos e substitutos dos serviços.

## Estrutura

As telas principais ficam em arquivos comuns, dentro de `migration/ui`: `app.*` (login e administração), `financeiro.*` (Clientes e Vencimentos) e `premium.css` (aparência). Depois de editar, execute `npm run ui` para gerar `ui-gerado.mjs`, que não deve ser editado à mão. Um vencimento é gravado em `movimentacoes` como despesa pendente em boleto; as faturas de cartão vêm de `cartoes` e `movimentacoes`. Os marcadores `/*@inserir:nome*/` recebem regras compartilhadas com o servidor.

`migration/release/worker.mjs` é a entrada do Worker; os módulos em `migration/` completam a aplicação. `migration/build-pages-static.mjs` gera os arquivos públicos em `migration/pages-dist/` e o manifesto de upload em `migration/qa/`. `migration/schema/` contém scripts de banco de diferentes etapas da implantação; não execute todos como instalador nem reaplique scripts históricos em produção.

Consulte [correções da auditoria](AUDIT-FIXES-2026-11-20.md), [recuperação](RECOVERY.md), [publicação](DEPLOYMENT.md) e [consolidação inicial](RELEASE-2026-11-20.md).

Segredos devem ficar nas variáveis protegidas da Cloudflare. Nunca envie `.env`, chaves ou senhas ao repositório. A remoção de um arquivo da versão principal não remove cópias do histórico; credenciais que tenham sido publicadas precisam ser revogadas no provedor.
