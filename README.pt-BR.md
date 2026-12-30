<div align="center">

# XiaoYi Starter

**Crie um site independente com um arquivo JSON e mantenha o controle do código-fonte.**

Escolha um diretório, uma wiki, uma ferramenta de navegador, um aplicativo de compartilhamento ou um SaaS.

[![Release](https://img.shields.io/github/v/release/fxbin/xiaoyi-starter?style=flat-square&color=087F72&label=release)](https://github.com/fxbin/xiaoyi-starter/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/fxbin/xiaoyi-starter/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-333942?style=flat-square)](LICENSE)
[![5 templates](https://img.shields.io/badge/templates-5-087F72?style=flat-square)](#xy-templates)
[![README in 8 languages](https://img.shields.io/badge/README-8%20languages-285879?style=flat-square)](#xy-languages)

<a name="xy-languages"></a>

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · **Português (Brasil)**

[**Testar a demonstração**](https://xiaoyi-starter.vercel.app/pt-BR/templates/browser-tool/) · [Início rápido](#xy-start) · [Modelos](#xy-templates) · [Guias](#xy-guides) · [Site oficial](https://xiaoyi-starter.vercel.app/pt-BR/) · [Enviar feedback](https://github.com/fxbin/xiaoyi-starter/issues)

</div>

---

## Teste o modelo Tool

Teste a remoção de duplicatas sem instalar nada. Abra a [demonstração](https://xiaoyi-starter.vercel.app/pt-BR/templates/browser-tool/) e cole estas três linhas.

```text
Kyoto
Seoul
Kyoto
```

Na tela e no arquivo TXT baixado, devem restar duas linhas, primeiro `Kyoto` e depois `Seoul`.

<a name="xy-start"></a>

## Início rápido

### Com um assistente de programação

Abra o repositório no Codex ou no Claude Code e cole este pedido.

```text
Leia AGENTS.md e use examples/tool-eight.json para criar uma ferramenta que remova linhas duplicadas.
Confira a lista de arquivos com --plan e gere o projeto em uma pasta nova fora do repositório.
Inicie a prévia local e verifique se o TXT baixado está sem duplicatas.
Envie a URL local sem publicar o site.
```

### Pelo terminal

Use **Node.js 24+** e **pnpm 10+**. Se já estiver na raiz do repositório, pule as duas primeiras linhas. Escolha uma pasta nova ou vazia fora do repositório e confira a lista de arquivos de `--plan` antes de gerar o projeto.

```sh
git clone https://github.com/fxbin/xiaoyi-starter.git
cd xiaoyi-starter
pnpm install --frozen-lockfile
pnpm create:site --config examples/tool-eight.json --target ../my-tool --plan
pnpm create:site --config examples/tool-eight.json --target ../my-tool
cd ../my-tool
pnpm install --frozen-lockfile
pnpm build
pnpm preview
```

Abra o caminho `/pt-BR/` na URL exibida pelo terminal e repita o teste. O [exemplo em oito idiomas](examples/tool-eight.json) abre em inglês. A prévia local usa `noindex`.

<a name="xy-templates"></a>

## Escolha um modelo

| Modelo | Uso | Exemplo |
|---|---|---|
| `lite` | Diretório com busca, filtros e favoritos | [Diretório](examples/directory.json) |
| `wiki` | Guias em Markdown com busca e links de referência | [Wiki](examples/wiki.json) |
| `tool` | Processamento de dados no navegador | [Limpeza de listas](examples/tool-eight.json) · [Editor de imagens](examples/tool-image.json) |
| `app` | Compartilhamento de convites sem conta e revogação de acesso | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | Contas, assinaturas e créditos com A7s Commerce | [Aplicativo SaaS](examples/saas-app.json) |

[Exemplos de criação com interface em inglês](docs/studio.md) · [Verificações antes da publicação](templates/shared/docs/deployment.md)

Os três modelos estáticos reutilizam variáveis de design, fontes e scripts de compilação do [A7s Builder](https://github.com/A7s-AI/a7s-builder). O exemplo de SaaS usa o gerador v1.8.0 com o módulo Commerce. [Componentes reutilizados e alterações](UPSTREAM.md)

## Personalize e verifique o site

- **Marca e conteúdo** — Edite a marca, o tema, a URL e o SEO no arquivo `site.config.json` do projeto gerado. Em seguida, compile o site novamente.
- **Idiomas** — Os modelos estáticos oferecem interface em oito idiomas. Configure `site.defaultLocale` e `site.supportedLocales` e adicione as traduções em `locales`. Criar uma rota não traduz o conteúdo. [Diretório bilíngue](examples/directory-i18n.json) · [Tradução da wiki](templates/wiki/docs/content-guide.md)
- **Verificação** — Interrompa a prévia com Ctrl+C. Instale o Chrome e execute `pnpm verify:local` no site estático gerado. Na raiz do gerador, execute `pnpm lint && pnpm test`.
- O [editor local de diretórios](docs/directory-studio.md) permite importar URLs, criar rascunhos opcionais com IA local, revisar itens e organizar coleções.
- **Combinação de recursos** — Escolha uma [configuração de exemplo](examples/composed-tool.json) e confira as dependências com `--plan`. [Guia de configuração](docs/capabilities.md) · [Acesso sem pagamento](examples/composed-access.json)
- **Pagamentos** — Todos os modelos aceitam [compras sem conta](examples/tool-commerce.json) ou [cobrança por conta](examples/saas-commerce.json). Nos sites leves, um servidor separado é gerado no mesmo repositório. [Guia de integração](templates/commerce/guide.md)
- **SaaS** — Consulte o [guia do Commerce](templates/saas-overlay/docs/xiaoyi-saas-guide.md) para desenvolver e atualizar o aplicativo.

<a name="xy-guides"></a>

## Guias e suporte

O [site oficial](https://xiaoyi-starter.vercel.app/pt-BR/) usa o modelo Lite. Explore as seis demonstrações e o [tutorial para criar um diretório](https://xiaoyi-starter.vercel.app/pt-BR/about/) em português. Os guias técnicos detalhados estão em chinês.

[Código do site](website/) · [Execução local](website/README.md#run-locally) · [Instruções para agentes](.agents/skills/xiaoyi-site-launch/SKILL.md) · [ZIP enxuto e somas de verificação](https://github.com/fxbin/xiaoyi-starter/releases/latest)

[Design](templates/shared/docs/experience.md) · [Pagamento único](templates/one-time/docs/one-time.md) · [Anúncios](templates/ads/docs/ads.md) · [Implantação](templates/shared/docs/deployment.md) · [Atualizações](docs/maintenance.md) · [Versões anteriores](docs/history.md)

[Licença MIT](LICENSE) · [Avisos de terceiros](THIRD_PARTY_NOTICES.md)

[Como contribuir](CONTRIBUTING.md) · [Relatar uma vulnerabilidade](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
