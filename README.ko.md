<div align="center">

# XiaoYi Starter

**JSON 파일 하나로 독립적인 웹사이트를 만들고 소스 코드를 직접 관리하세요.**

디렉터리, 위키, 브라우저 도구, 공유 앱, SaaS 중에서 선택할 수 있습니다.

[![Release](https://img.shields.io/github/v/release/fxbin/xiaoyi-starter?style=flat-square&color=087F72&label=release)](https://github.com/fxbin/xiaoyi-starter/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/fxbin/xiaoyi-starter/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-333942?style=flat-square)](LICENSE)
[![5 templates](https://img.shields.io/badge/templates-5-087F72?style=flat-square)](#xy-templates)
[![README in 8 languages](https://img.shields.io/badge/README-8%20languages-285879?style=flat-square)](#xy-languages)

<a name="xy-languages"></a>

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · **한국어** · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md)

[**데모 체험**](https://xiaoyi-starter.vercel.app/ko/templates/browser-tool/) · [빠른 시작](#xy-start) · [템플릿](#xy-templates) · [가이드](#xy-guides) · [공식 사이트](https://xiaoyi-starter.vercel.app/ko/) · [의견 보내기](https://github.com/fxbin/xiaoyi-starter/issues)

</div>

---

## Tool 템플릿 체험하기

설치할 필요 없이 [목록 중복 제거 데모](https://xiaoyi-starter.vercel.app/ko/templates/browser-tool/)에 아래 세 줄을 붙여넣으세요.

```text
Kyoto
Seoul
Kyoto
```

화면과 다운로드한 TXT 파일 모두에 `Kyoto`, `Seoul` 순서로 두 줄만 남습니다.

<a name="xy-start"></a>

## 빠른 시작

### AI 코딩 도우미로 시작하기

Codex 또는 Claude Code에서 이 저장소를 열고 아래 요청을 붙여넣으세요.

```text
AGENTS.md를 읽고 examples/tool-eight.json으로 목록 중복 제거 도구를 만들어 줘.
먼저 --plan으로 파일 목록을 확인하고 저장소 밖의 새 폴더에 프로젝트를 생성해 줘.
로컬에서 실행하고 다운로드한 TXT 파일에 중복이 없는지 확인해 줘.
미리보기 URL을 알려 주고 배포는 하지 마.
```

### 터미널에서 시작하기

**Node.js 24 이상**과 **pnpm 10 이상**이 필요합니다. 이미 저장소 루트에 있다면 처음 두 줄은 건너뛰세요. 저장소 밖의 새 경로나 빈 폴더를 지정하고 `--plan`의 파일 목록을 확인한 뒤 생성하세요.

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

터미널에 표시된 주소의 `/ko/` 경로를 열고 위의 예시를 다시 실행하세요. [8개 언어 예제](examples/tool-eight.json)의 기본 언어는 영어입니다. 로컬 미리보기에는 `noindex`가 적용됩니다.

<a name="xy-templates"></a>

## 템플릿 선택

| 템플릿 | 용도 | 설정 예제 |
|---|---|---|
| `lite` | 검색, 필터, 북마크를 지원하는 디렉터리 | [디렉터리](examples/directory.json) |
| `wiki` | 검색과 역링크가 있는 Markdown 문서 | [위키](examples/wiki.json) |
| `tool` | 브라우저에서 데이터를 처리하는 도구 | [목록 정리](examples/tool-eight.json) · [이미지 편집](examples/tool-image.json) |
| `app` | 계정 없이 초대장을 공유하고 접근 권한 회수 | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | A7s Commerce 기반 계정, 구독, 크레딧 | [SaaS 앱](examples/saas-app.json) |

[제작 예제(영어 UI)](docs/studio.md) · [배포 전 점검](templates/shared/docs/deployment.md)

세 가지 정적 템플릿은 [A7s Builder](https://github.com/A7s-AI/a7s-builder)의 디자인 토큰, 글꼴, 빌드 스크립트를 사용합니다. 기본 SaaS 예제는 v1.8.0 생성기와 Commerce 모듈을 사용합니다. [재사용 및 변경 내역](UPSTREAM.md)

## 사이트 설정과 검증

- **브랜드와 콘텐츠** — 생성된 프로젝트의 `site.config.json`에서 브랜드, 테마, URL, SEO 설정을 바꾼 뒤 다시 빌드하세요.
- **언어** — 정적 템플릿은 8개 언어의 UI를 지원합니다. `site.defaultLocale`과 `site.supportedLocales`를 지정하고 `locales`에 번역문을 추가하세요. 경로를 추가해도 본문은 자동으로 번역되지 않습니다. [이중 언어 디렉터리](examples/directory-i18n.json) · [위키 번역](templates/wiki/docs/content-guide.md)
- **검증** — Ctrl+C로 미리보기를 종료하세요. Chrome을 설치한 뒤 생성된 정적 사이트에서 `pnpm verify:local`을 실행하세요. 생성기 저장소에서는 `pnpm lint && pnpm test`를 실행합니다.
- [로컬 디렉터리 편집기](docs/directory-studio.md)는 URL 가져오기, 선택적 로컬 AI 초안 작성, 검토 및 모음 구성을 지원합니다.
- **기능 조합** — [설정 예제](examples/composed-tool.json)를 선택하고 `--plan`으로 의존성을 확인하세요. [조합 가이드](docs/capabilities.md) · [결제 없는 접근 제어](examples/composed-access.json)
- **결제** — 모든 템플릿에서 [비회원 구매](examples/tool-commerce.json) 또는 [계정 기반 결제](examples/saas-commerce.json)를 선택할 수 있습니다. 경량 사이트에는 같은 저장소에 별도 서버가 생성됩니다. [연동 가이드](templates/commerce/guide.md)
- **SaaS** — 개발과 업그레이드는 [Commerce 설정 가이드](templates/saas-overlay/docs/xiaoyi-saas-guide.md)를 따르세요.

<a name="xy-guides"></a>

## 가이드와 지원

[공식 사이트](https://xiaoyi-starter.vercel.app/ko/)도 Lite 템플릿으로 만들었습니다. 데모 6개와 [디렉터리 제작 가이드](https://xiaoyi-starter.vercel.app/ko/about/)를 한국어로 볼 수 있습니다. 아래의 상세 기술 문서는 중국어로 제공됩니다.

[공식 사이트 소스](website/) · [로컬 실행](website/README.md#run-locally) · [에이전트 지침](.agents/skills/xiaoyi-site-launch/SKILL.md) · [경량 ZIP 및 체크섬](https://github.com/fxbin/xiaoyi-starter/releases/latest)

[디자인](templates/shared/docs/experience.md) · [일회성 결제](templates/one-time/docs/one-time.md) · [광고](templates/ads/docs/ads.md) · [배포](templates/shared/docs/deployment.md) · [업그레이드](docs/maintenance.md) · [이전 버전](docs/history.md)

[MIT 라이선스](LICENSE) · [제3자 고지](THIRD_PARTY_NOTICES.md)

[기여 방법](CONTRIBUTING.md) · [보안 취약점 신고](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
