<div align="center">

# XiaoYi Starter

**Un archivo JSON para crear un sitio independiente con su propio código fuente.**

Crea un directorio, una wiki, una herramienta web, una aplicación para compartir contenido o un SaaS.

[![Release](https://img.shields.io/github/v/release/fxbin/xiaoyi-starter?style=flat-square&color=087F72&label=release)](https://github.com/fxbin/xiaoyi-starter/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/fxbin/xiaoyi-starter/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-333942?style=flat-square)](LICENSE)
[![5 templates](https://img.shields.io/badge/templates-5-087F72?style=flat-square)](#xy-templates)
[![README in 8 languages](https://img.shields.io/badge/README-8%20languages-285879?style=flat-square)](#xy-languages)

<a name="xy-languages"></a>

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · **Español** · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md)

[**Probar la demo**](https://xiaoyi-starter.vercel.app/es/templates/browser-tool/) · [Inicio rápido](#xy-start) · [Plantillas](#xy-templates) · [Guías](#xy-guides) · [Sitio web](https://xiaoyi-starter.vercel.app/es/) · [Comentarios](https://github.com/fxbin/xiaoyi-starter/issues)

</div>

---

## Prueba la plantilla Tool

Prueba la limpieza de listas sin instalar nada. Abre la [demo](https://xiaoyi-starter.vercel.app/es/templates/browser-tool/) y pega estas tres líneas.

```text
Kyoto
Seoul
Kyoto
```

Tanto en la pantalla como en el archivo TXT descargado deben quedar dos líneas, primero `Kyoto` y luego `Seoul`.

<a name="xy-start"></a>

## Inicio rápido

### Con un asistente de programación

Abre el repositorio en Codex o Claude Code y pega esta petición.

```text
Lee AGENTS.md y usa examples/tool-eight.json para crear una herramienta que quite líneas duplicadas.
Revisa la lista de archivos con --plan y genera el proyecto en una carpeta nueva fuera del repositorio.
Abre la vista previa local y comprueba que el TXT descargado no contenga duplicados.
Dame la URL local sin publicar el sitio.
```

### Desde la terminal

Necesitas **Node.js 24+** y **pnpm 10+**. Si ya estás en la raíz del repositorio, omite las dos primeras líneas. Elige una carpeta nueva o vacía fuera del repositorio y revisa los archivos que muestra `--plan` antes de generar el sitio.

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

Abre la ruta `/es/` en la URL que muestra la terminal y repite la prueba. El [ejemplo en ocho idiomas](examples/tool-eight.json) se abre en inglés. La vista previa local usa `noindex`.

<a name="xy-templates"></a>

## Elige una plantilla

| Plantilla | Uso | Ejemplo |
|---|---|---|
| `lite` | Directorio con búsqueda, filtros y favoritos | [Directorio](examples/directory.json) |
| `wiki` | Guías en Markdown con búsqueda y enlaces entrantes | [Wiki](examples/wiki.json) |
| `tool` | Procesamiento de datos en el navegador | [Limpiar listas](examples/tool-eight.json) · [Editor de imágenes](examples/tool-image.json) |
| `app` | Compartir invitaciones sin cuenta y revocar el acceso | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | Cuentas, suscripciones y créditos con A7s Commerce | [Aplicación SaaS](examples/saas-app.json) |

[Ejemplos creativos con interfaz en inglés](docs/studio.md) · [Comprobaciones antes de publicar](templates/shared/docs/deployment.md)

Las tres plantillas estáticas reutilizan variables de diseño, fuentes y scripts de compilación de [A7s Builder](https://github.com/A7s-AI/a7s-builder). El ejemplo SaaS usa el generador v1.8.0 con el módulo Commerce. [Componentes reutilizados y cambios](UPSTREAM.md)

## Personaliza y verifica tu sitio

- **Marca y contenido** — Edita la marca, el tema, la URL y el SEO en `site.config.json` del proyecto generado. Vuelve a compilar el sitio.
- **Idiomas** — Las plantillas estáticas ofrecen la interfaz en ocho idiomas. Configura `site.defaultLocale` y `site.supportedLocales` y añade las traducciones en `locales`. Añadir una ruta no traduce el contenido. [Directorio bilingüe](examples/directory-i18n.json) · [Traducir la wiki](templates/wiki/docs/content-guide.md)
- **Verificación** — Detén la vista previa con Ctrl+C. Instala Chrome y ejecuta `pnpm verify:local` en el sitio estático generado. En la raíz del generador, ejecuta `pnpm lint && pnpm test`.
- El [editor local del directorio](docs/directory-studio.md) permite importar URL, preparar borradores con IA local de forma opcional, revisar entradas y crear colecciones.
- **Combinar funciones** — Elige una [configuración de ejemplo](examples/composed-tool.json) y comprueba las dependencias con `--plan`. [Guía de configuración](docs/capabilities.md) · [Acceso sin pagos](examples/composed-access.json)
- **Pagos** — Todas las plantillas admiten [compras sin cuenta](examples/tool-commerce.json) o [facturación con cuenta](examples/saas-commerce.json). En los sitios ligeros se genera un servidor independiente en el mismo repositorio. [Guía de integración](templates/commerce/guide.md)
- **SaaS** — Para desarrollar y actualizar la aplicación, sigue la [guía de Commerce](templates/saas-overlay/docs/xiaoyi-saas-guide.md).

<a name="xy-guides"></a>

## Guías y ayuda

El [sitio oficial](https://xiaoyi-starter.vercel.app/es/) usa la plantilla Lite. Prueba las seis demos o sigue la [guía para crear un directorio](https://xiaoyi-starter.vercel.app/es/about/) en español. Las guías técnicas detalladas están en chino.

[Código del sitio](website/) · [Ejecución local](website/README.md#run-locally) · [Instrucciones para agentes](.agents/skills/xiaoyi-site-launch/SKILL.md) · [ZIP ligero y sumas de comprobación](https://github.com/fxbin/xiaoyi-starter/releases/latest)

[Diseño](templates/shared/docs/experience.md) · [Pagos únicos](templates/one-time/docs/one-time.md) · [Anuncios](templates/ads/docs/ads.md) · [Despliegue](templates/shared/docs/deployment.md) · [Actualizaciones](docs/maintenance.md) · [Versiones anteriores](docs/history.md)

[Licencia MIT](LICENSE) · [Avisos de terceros](THIRD_PARTY_NOTICES.md)

[Cómo contribuir](CONTRIBUTING.md) · [Notificar una vulnerabilidad](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
