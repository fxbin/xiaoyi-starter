<div align="center">

# XiaoYi Starter

**Eine JSON-Datei für eine eigenständige Website mit eigenem Quellcode.**

Erstelle ein Verzeichnis, ein Wiki, ein Browser-Tool, eine App zum Teilen oder ein SaaS-Produkt.

[![Release](https://img.shields.io/github/v/release/fxbin/xiaoyi-starter?style=flat-square&color=087F72&label=release)](https://github.com/fxbin/xiaoyi-starter/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/fxbin/xiaoyi-starter/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-333942?style=flat-square)](LICENSE)
[![5 templates](https://img.shields.io/badge/templates-5-087F72?style=flat-square)](#xy-templates)
[![README in 8 languages](https://img.shields.io/badge/README-8%20languages-285879?style=flat-square)](#xy-languages)

<a name="xy-languages"></a>

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Deutsch** · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md)

[**Demo testen**](https://xiaoyi-starter.vercel.app/de/templates/browser-tool/) · [Schnellstart](#xy-start) · [Vorlagen](#xy-templates) · [Anleitungen](#xy-guides) · [Website](https://xiaoyi-starter.vercel.app/de/) · [Feedback](https://github.com/fxbin/xiaoyi-starter/issues)

</div>

---

## Die Tool-Vorlage testen

Teste die Listenbereinigung ohne Installation. Öffne die [Live-Demo](https://xiaoyi-starter.vercel.app/de/templates/browser-tool/) und füge diese drei Zeilen ein.

```text
Kyoto
Seoul
Kyoto
```

Auf dem Bildschirm und in der heruntergeladenen TXT-Datei bleiben zwei Zeilen übrig, zuerst `Kyoto`, dann `Seoul`.

<a name="xy-start"></a>

## Schnellstart

### Mit einem KI-Assistenten

Öffne das Repository in Codex oder Claude Code und füge diesen Auftrag ein.

```text
Lies AGENTS.md. Erstelle mit examples/tool-eight.json ein Tool zum Entfernen doppelter Zeilen.
Prüfe mit --plan die Dateiliste und erzeuge das Projekt in einem neuen Ordner außerhalb des Repositorys.
Starte die lokale Vorschau und prüfe die TXT-Datei auf Duplikate.
Gib mir die lokale URL. Veröffentliche das Projekt nicht.
```

### Im Terminal

Du brauchst **Node.js 24+** und **pnpm 10+**. Wenn du schon im Stammverzeichnis des Repositorys bist, überspringe die ersten beiden Zeilen. Wähle einen neuen oder leeren Ordner außerhalb des Repositorys. Prüfe die Ausgabe von `--plan`, bevor du das Projekt erzeugst.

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

Öffne unter der angezeigten URL den Pfad `/de/` und wiederhole den Test. Das [Beispiel in acht Sprachen](examples/tool-eight.json) startet auf Englisch. Die lokale Vorschau verwendet `noindex`.

<a name="xy-templates"></a>

## Vorlage wählen

| Vorlage | Einsatzbereich | Beispiel |
|---|---|---|
| `lite` | Verzeichnis mit Suche, Filtern und Lesezeichen | [Verzeichnis](examples/directory.json) |
| `wiki` | Markdown-Dokumentation mit Suche und Rückverweisen | [Wiki](examples/wiki.json) |
| `tool` | Daten direkt im Browser verarbeiten | [Listen bereinigen](examples/tool-eight.json) · [Bildeditor](examples/tool-image.json) |
| `app` | Einladungen ohne Konto teilen und den Zugriff widerrufen | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | Konten, Abos und Guthaben mit A7s Commerce | [SaaS-App](examples/saas-app.json) |

[Kreativbeispiele mit englischer Oberfläche](docs/studio.md) · [Vor der Veröffentlichung](templates/shared/docs/deployment.md)

Die drei statischen Vorlagen verwenden Design-Tokens, Schriften und Build-Skripte von [A7s Builder](https://github.com/A7s-AI/a7s-builder). Das SaaS-Beispiel nutzt den Generator v1.8.0 mit dem Commerce-Modul. [Übernommene Komponenten und Änderungen](UPSTREAM.md)

## Website anpassen und prüfen

- **Marke und Inhalte** — Passe in der erzeugten Datei `site.config.json` Marke, Design, URL und SEO an. Erstelle dann einen neuen Build.
- **Sprachen** — Die statischen Vorlagen bieten eine Oberfläche in acht Sprachen. Lege `site.defaultLocale` und `site.supportedLocales` fest und ergänze die Übersetzungen unter `locales`. Eine neue Route übersetzt keine Inhalte. [Zweisprachiges Verzeichnis](examples/directory-i18n.json) · [Wiki übersetzen](templates/wiki/docs/content-guide.md)
- **Prüfung** — Beende die Vorschau mit Strg+C. Installiere Chrome und führe `pnpm verify:local` im erzeugten statischen Projekt aus. Teste den Generator im Stammverzeichnis mit `pnpm lint && pnpm test`.
- Im [lokalen Verzeichniseditor](docs/directory-studio.md) kannst du URLs importieren, auf Wunsch mit lokaler KI Entwürfe erstellen, Einträge prüfen und Sammlungen anlegen.
- **Funktionen kombinieren** — Wähle eine [Beispielkonfiguration](examples/composed-tool.json) und prüfe die Abhängigkeiten mit `--plan`. [Anleitung](docs/capabilities.md) · [Zugriff ohne Zahlung](examples/composed-access.json)
- **Zahlungen** — Alle Vorlagen unterstützen [Gastkäufe](examples/tool-commerce.json) oder [Abrechnung mit Konto](examples/saas-commerce.json). Bei den schlanken Vorlagen entsteht ein separater Server im selben Repository. [Integration](templates/commerce/guide.md)
- **SaaS** — Für Entwicklung und Updates gilt die [Commerce-Anleitung](templates/saas-overlay/docs/xiaoyi-saas-guide.md).

<a name="xy-guides"></a>

## Anleitungen und Hilfe

Die [Website](https://xiaoyi-starter.vercel.app/de/) selbst basiert auf Lite. Dort findest du sechs Demos und die [Anleitung für ein Verzeichnis](https://xiaoyi-starter.vercel.app/de/about/) auf Deutsch. Die technischen Handbücher sind auf Chinesisch.

[Quellcode der Website](website/) · [Lokal starten](website/README.md#run-locally) · [Anleitung für KI-Agenten](.agents/skills/xiaoyi-site-launch/SKILL.md) · [Schlankes ZIP und Prüfsummen](https://github.com/fxbin/xiaoyi-starter/releases/latest)

[Design](templates/shared/docs/experience.md) · [Einmalzahlungen](templates/one-time/docs/one-time.md) · [Werbung](templates/ads/docs/ads.md) · [Bereitstellung](templates/shared/docs/deployment.md) · [Updates](docs/maintenance.md) · [Frühere Versionen](docs/history.md)

[MIT-Lizenz](LICENSE) · [Hinweise zu Drittanbietern](THIRD_PARTY_NOTICES.md)

[Mitwirken](CONTRIBUTING.md) · [Sicherheitslücke melden](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
