<div align="center">

# XiaoYi Starter

**Un fichier JSON pour créer un site autonome avec son propre code source.**

Créez un annuaire, un wiki, un outil dans le navigateur, une application de partage ou un service SaaS.

[![Release](https://img.shields.io/github/v/release/fxbin/xiaoyi-starter?style=flat-square&color=087F72&label=release)](https://github.com/fxbin/xiaoyi-starter/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/fxbin/xiaoyi-starter/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-333942?style=flat-square)](LICENSE)
[![5 templates](https://img.shields.io/badge/templates-5-087F72?style=flat-square)](#xy-templates)
[![README in 8 languages](https://img.shields.io/badge/README-8%20languages-285879?style=flat-square)](#xy-languages)

<a name="xy-languages"></a>

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Español](README.es.md) · **Français** · [Português (Brasil)](README.pt-BR.md)

[**Essayer la démo**](https://xiaoyi-starter.vercel.app/fr/templates/browser-tool/) · [Démarrage rapide](#xy-start) · [Modèles](#xy-templates) · [Guides](#xy-guides) · [Site officiel](https://xiaoyi-starter.vercel.app/fr/) · [Avis et questions](https://github.com/fxbin/xiaoyi-starter/issues)

</div>

---

## Essayer le modèle Tool

Testez la suppression des doublons sans installation. Ouvrez la [démo](https://xiaoyi-starter.vercel.app/fr/templates/browser-tool/) et collez ces trois lignes.

```text
Kyoto
Seoul
Kyoto
```

À l’écran comme dans le fichier TXT téléchargé, il doit rester deux lignes, d’abord `Kyoto`, puis `Seoul`.

<a name="xy-start"></a>

## Démarrage rapide

### Avec un assistant de programmation

Ouvrez le dépôt dans Codex ou Claude Code et collez cette demande.

```text
Lis AGENTS.md et utilise examples/tool-eight.json pour créer un outil qui supprime les lignes en double.
Vérifie la liste des fichiers avec --plan et crée le projet dans un nouveau dossier hors du dépôt.
Lance l’aperçu local et vérifie que le fichier TXT téléchargé ne contient aucun doublon.
Donne-moi l’URL locale sans publier le site.
```

### Dans le terminal

Utilisez **Node.js 24+** et **pnpm 10+**. Si vous êtes déjà à la racine du dépôt, ignorez les deux premières lignes. Choisissez un dossier vide ou un nouveau chemin hors du dépôt. Vérifiez la liste des fichiers avec `--plan` avant de générer le site.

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

Ouvrez le chemin `/fr/` à l’adresse affichée et répétez le test. L’[exemple en huit langues](examples/tool-eight.json) s’ouvre en anglais. L’aperçu local utilise `noindex`.

<a name="xy-templates"></a>

## Choisir un modèle

| Modèle | Usage | Exemple |
|---|---|---|
| `lite` | Annuaire avec recherche, filtres et favoris | [Annuaire](examples/directory.json) |
| `wiki` | Guides Markdown avec recherche et liens entrants | [Wiki](examples/wiki.json) |
| `tool` | Traitement des données dans le navigateur | [Nettoyage de listes](examples/tool-eight.json) · [Éditeur d’images](examples/tool-image.json) |
| `app` | Partage d’invitations sans compte et révocation des accès | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | Comptes, abonnements et crédits avec A7s Commerce | [Application SaaS](examples/saas-app.json) |

[Exemples de création avec interface en anglais](docs/studio.md) · [Contrôles avant publication](templates/shared/docs/deployment.md)

Les trois modèles statiques reprennent les variables de style, les polices et les scripts de compilation d’[A7s Builder](https://github.com/A7s-AI/a7s-builder). L’exemple SaaS utilise le générateur v1.8.0 avec le module Commerce. [Composants repris et modifications](UPSTREAM.md)

## Personnaliser et vérifier le site

- **Identité et contenu** — Modifiez la marque, le thème, l’URL et le référencement dans le fichier `site.config.json` du projet généré, puis recompilez le site.
- **Langues** — Les modèles statiques proposent une interface en huit langues. Définissez `site.defaultLocale` et `site.supportedLocales`, puis ajoutez les traductions dans `locales`. Ajouter une route ne traduit pas le contenu. [Annuaire bilingue](examples/directory-i18n.json) · [Traduire le wiki](templates/wiki/docs/content-guide.md)
- **Vérification** — Arrêtez l’aperçu avec Ctrl+C. Installez Chrome et lancez `pnpm verify:local` dans le site statique généré. À la racine du générateur, lancez `pnpm lint && pnpm test`.
- L’[éditeur local d’annuaire](docs/directory-studio.md) permet d’importer des URL, de préparer des brouillons avec une IA locale en option, de relire les fiches et de créer des collections.
- **Combiner les fonctionnalités** — Choisissez un [exemple de configuration](examples/composed-tool.json) et contrôlez les dépendances avec `--plan`. [Guide de configuration](docs/capabilities.md) · [Accès sans paiement](examples/composed-access.json)
- **Paiements** — Tous les modèles proposent les [achats sans compte](examples/tool-commerce.json) ou la [facturation par compte](examples/saas-commerce.json). Pour les sites légers, un serveur distinct est généré dans le même dépôt. [Guide d’intégration](templates/commerce/guide.md)
- **SaaS** — Consultez le [guide Commerce](templates/saas-overlay/docs/xiaoyi-saas-guide.md) pour le développement et les mises à niveau.

<a name="xy-guides"></a>

## Guides et assistance

Le [site officiel](https://xiaoyi-starter.vercel.app/fr/) utilise le modèle Lite. Découvrez les six démos et le [tutoriel de création d’un annuaire](https://xiaoyi-starter.vercel.app/fr/about/) en français. Les guides techniques détaillés sont en chinois.

[Code du site](website/) · [Exécution locale](website/README.md#run-locally) · [Instructions pour les agents](.agents/skills/xiaoyi-site-launch/SKILL.md) · [ZIP allégé et sommes de contrôle](https://github.com/fxbin/xiaoyi-starter/releases/latest)

[Design](templates/shared/docs/experience.md) · [Paiement unique](templates/one-time/docs/one-time.md) · [Publicité](templates/ads/docs/ads.md) · [Déploiement](templates/shared/docs/deployment.md) · [Mises à niveau](docs/maintenance.md) · [Anciennes versions](docs/history.md)

[Licence MIT](LICENSE) · [Mentions relatives aux tiers](THIRD_PARTY_NOTICES.md)

[Contribuer](CONTRIBUTING.md) · [Signaler une faille de sécurité](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
