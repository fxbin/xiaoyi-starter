/**
 * Built-in UI dictionaries for the SaaS template public pages (en, zh-CN, ja).
 * Key parity across all locales is enforced by tests/saas.test.mjs.
 */
export interface SaasMessages {
  'nav.skip': string
  'nav.primary': string
  'nav.language': string
  'nav.home': string
  'nav.pricing': string
  'nav.privacy': string
  'nav.terms': string
  'nav.signIn': string
  'nav.workspace': string
  'hero.ctaPrimary': string
  'hero.ctaPricing': string
  'home.featuresTitle': string
  'home.workflowTitle': string
  'home.step1': string
  'home.step2': string
  'home.step3': string
  'home.faqTitle': string
  'pricing.eyebrow': string
  'pricing.title': string
  'pricing.h1': string
  'pricing.lead': string
  'pricing.creditsIncluded': string
  'pricing.oneTime': string
  'pricing.monthly': string
  'pricing.cta': string
  'pricing.freeNote': string
  'privacy.eyebrow': string
  'privacy.title': string
  'privacy.h1': string
  'privacy.s1Title': string
  'privacy.s2Title': string
  'privacy.s2Body': string
  'privacy.s3Title': string
  'privacy.contactPrefix': string
  'privacy.back': string
  'terms.eyebrow': string
  'terms.title': string
  'terms.h1': string
  'terms.body1': string
  'terms.body2': string
  'terms.body3': string
  'terms.back': string
  'login.title': string
  'login.description': string
  'login.h1': string
  'login.fallback': string
  'app.title': string
  'app.description': string
  'app.h1': string
  'app.fallback': string
  'notFound.eyebrow': string
  'notFound.title': string
  'notFound.description': string
  'notFound.h1': string
  'notFound.body': string
  'notFound.backHome': string
}

const EN: SaasMessages = {
  'nav.skip': 'Skip to content',
  'nav.primary': 'Primary navigation',
  'nav.language': 'Language',
  'nav.home': 'Overview',
  'nav.pricing': 'Pricing',
  'nav.privacy': 'Privacy',
  'nav.terms': 'Terms',
  'nav.signIn': 'Sign in',
  'nav.workspace': 'Workspace',
  'hero.ctaPrimary': 'Open Workspace',
  'hero.ctaPricing': 'View Pricing',
  'home.featuresTitle': 'Built-in SaaS foundations',
  'home.workflowTitle': 'How the workspace operates',
  'home.step1': 'Create an account with salted PBKDF2-SHA256 authentication and receive starter credits.',
  'home.step2': 'Run structured brief audits that atomically deduct credits and record owner-scoped job outputs.',
  'home.step3': 'Top up credits via hosted checkout fulfilled strictly after cryptographic webhook verification.',
  'home.faqTitle': 'Frequently asked questions',
  'pricing.eyebrow': 'Transparent billing',
  'pricing.title': 'Pricing',
  'pricing.h1': 'Simple credit packs and plans',
  'pricing.lead': 'Every checkout order is verified server-side before credits are added to your account ledger.',
  'pricing.creditsIncluded': '{credits} workspace credits',
  'pricing.oneTime': 'One-time',
  'pricing.monthly': 'Monthly subscription',
  'pricing.cta': 'Sign in to purchase',
  'pricing.freeNote': 'New accounts start with starter credits so you can test the full workspace before paying.',
  'privacy.eyebrow': 'Privacy & data flow',
  'privacy.title': 'Privacy Policy',
  'privacy.h1': 'Privacy and account data',
  'privacy.s1Title': 'Data stored for your workspace',
  'privacy.s2Title': 'Payments and billing boundaries',
  'privacy.s2Body': 'Card and payment details are handled directly by the configured payment provider (Waffo Pancake or Dodo Payments). Our database stores only order IDs, amounts, channel flags, and verified webhook event records.',
  'privacy.s3Title': 'Contact',
  'privacy.contactPrefix': 'For data export, account deletion, or privacy inquiries, email',
  'privacy.back': 'Back to overview',
  'terms.eyebrow': 'Terms of service',
  'terms.title': 'Terms of Service',
  'terms.h1': 'Workspace and billing terms',
  'terms.body1': 'You are responsible for keeping your account credentials secure and for the briefs submitted inside your workspace.',
  'terms.body2': 'Credits are granted strictly after verified payment completion and deducted only when a workspace job succeeds or is recorded in your credit ledger.',
  'terms.body3': 'Simulation and sandbox transactions are isolated from real customer billing and never represent live charges.',
  'terms.back': 'Back to overview',
  'login.title': 'Sign in',
  'login.description': 'Sign in or create an account to access your private workspace, credit ledger, and billing settings.',
  'login.h1': 'Access your workspace',
  'login.fallback': 'Enable JavaScript to sign in or create an account with PBKDF2-SHA256 session authentication. Private authentication pages stay excluded from search indexing.',
  'app.title': 'Workspace',
  'app.description': 'Private SaaS account dashboard for running brief audit jobs, reviewing credit ledger entries, and topping up credits.',
  'app.h1': 'Account workspace',
  'app.fallback': 'Enable JavaScript to load your private workspace, live credit balance, job history, and billing controls. This route is always marked noindex, nofollow.',
  'notFound.eyebrow': '404',
  'notFound.title': 'Page Not Found',
  'notFound.description': 'The requested page could not be found.',
  'notFound.h1': 'This page does not exist',
  'notFound.body': 'Return to the overview page or review transparent pricing plans.',
  'notFound.backHome': 'Back to overview',
}

const ZH_CN: SaasMessages = {
  'nav.skip': '跳到正文',
  'nav.primary': '主导航',
  'nav.language': '语言',
  'nav.home': '概览',
  'nav.pricing': '定价',
  'nav.privacy': '隐私说明',
  'nav.terms': '条款',
  'nav.signIn': '登录',
  'nav.workspace': '工作台',
  'hero.ctaPrimary': '进入工作台',
  'hero.ctaPricing': '查看定价',
  'home.featuresTitle': '内置 SaaS 基础能力',
  'home.workflowTitle': '工作台核心流程',
  'home.step1': '使用加盐 PBKDF2-SHA256 注册账号，自动获得幂等新人体验积分。',
  'home.step2': '提交任务并原子扣减积分，记录按账号隔离的任务结果与账本流水。',
  'home.step3': '通过托管结账充值，仅在服务端完成签名 Webhook 验签后发放积分。',
  'home.faqTitle': '常见问题',
  'pricing.eyebrow': '透明计费',
  'pricing.title': '定价方案',
  'pricing.h1': '清晰的积分包与订阅方案',
  'pricing.lead': '所有订单均经过服务端密码学验签后才会写入积分账本，重复回调不会重复入账。',
  'pricing.creditsIncluded': '含 {credits} 积分',
  'pricing.oneTime': '一次性购买',
  'pricing.monthly': '按月订阅',
  'pricing.cta': '登录后购买',
  'pricing.freeNote': '新注册账号默认获赠体验积分，可先完整走通工作台流程再决定是否付费。',
  'privacy.eyebrow': '隐私与数据流',
  'privacy.title': '隐私政策',
  'privacy.h1': '隐私与账号数据说明',
  'privacy.s1Title': '工作台存储的数据',
  'privacy.s2Title': '支付与账单边界',
  'privacy.s2Body': '银行卡等敏感支付信息由配置的支付服务商（Waffo Pancake 或 Dodo Payments）直接处理，本站数据库仅记录订单号、金额、渠道标识与验签后的回调事件。',
  'privacy.s3Title': '联系方式',
  'privacy.contactPrefix': '如需导出数据、注销账号或咨询隐私问题，请联系',
  'privacy.back': '返回概览',
  'terms.eyebrow': '服务条款',
  'terms.title': '服务条款',
  'terms.h1': '工作台与计费条款',
  'terms.body1': '请妥善保管账号密码，并对你在工作台中提交的文本内容负责。',
  'terms.body2': '积分仅在支付回调验签通过后发放，并在执行任务时按账本规则幂等扣减。',
  'terms.body3': '本地模拟与沙盒测试订单均与真实客户实付严格隔离，不会产生真实扣款。',
  'terms.back': '返回概览',
  'login.title': '登录',
  'login.description': '登录或注册账号以访问私有工作台、积分账本和账单管理。',
  'login.h1': '登录或创建账号',
  'login.fallback': '请启用 JavaScript 以完成加盐 PBKDF2-SHA256 注册与登录。该认证页面默认禁止搜索引擎收录。',
  'app.title': '工作台',
  'app.description': '私有 SaaS 工作台，用于执行任务、查看积分流水与管理充值。',
  'app.h1': '账号工作台',
  'app.fallback': '请启用 JavaScript 以加载实时积分余额、任务记录和账单操作。该页面始终标记为 noindex, nofollow。',
  'notFound.eyebrow': '404',
  'notFound.title': '页面不存在',
  'notFound.description': '未找到对应的页面。',
  'notFound.h1': '该页面不存在',
  'notFound.body': '请返回概览页或查看透明定价方案。',
  'notFound.backHome': '返回概览',
}

const JA: SaasMessages = {
  'nav.skip': '本文へ移動',
  'nav.primary': 'メインナビゲーション',
  'nav.language': '言語',
  'nav.home': '概要',
  'nav.pricing': '料金',
  'nav.privacy': 'プライバシー',
  'nav.terms': '利用規約',
  'nav.signIn': 'ログイン',
  'nav.workspace': 'ワークスペース',
  'hero.ctaPrimary': 'ワークスペースを開く',
  'hero.ctaPricing': '料金を見る',
  'home.featuresTitle': '内蔵 SaaS 基盤',
  'home.workflowTitle': '利用の流れ',
  'home.step1': 'ソルト付き PBKDF2-SHA256 認証でアカウントを作成し、初回クレジットを受け取ります。',
  'home.step2': 'ブリーフ診断を実行してクレジットを原子的に消費し、結果をアカウントごとに保存します。',
  'home.step3': 'ホスト型決済でクレジットを購入し、署名検証済み Webhook 受信後にのみ付与します。',
  'home.faqTitle': 'よくある質問',
  'pricing.eyebrow': '明朗な課金体系',
  'pricing.title': '料金プラン',
  'pricing.h1': 'シンプルなクレジットパックとプラン',
  'pricing.lead': 'すべての決済はサーバー側で暗号署名を確認してから台帳に反映されます。',
  'pricing.creditsIncluded': '{credits} クレジット付き',
  'pricing.oneTime': '買い切り',
  'pricing.monthly': '月額サブスクリプション',
  'pricing.cta': 'ログインして購入',
  'pricing.freeNote': '新規アカウントにはお試しクレジットが付与されるため、課金前にワークスペースを確認できます。',
  'privacy.eyebrow': 'プライバシー',
  'privacy.title': 'プライバシーポリシー',
  'privacy.h1': 'プライバシーとアカウントデータ',
  'privacy.s1Title': '保存するデータ',
  'privacy.s2Title': '決済処理の境界',
  'privacy.s2Body': '決済情報は決済プロバイダ（Waffo Pancake または Dodo Payments）が直接処理し、本サイトでは注文ID・金額・チャネル区分・検証済みイベントのみを保存します。',
  'privacy.s3Title': 'お問い合わせ',
  'privacy.contactPrefix': 'データ出力や削除のご依頼はこちらまでご連絡ください:',
  'privacy.back': '概要に戻る',
  'terms.eyebrow': '利用規約',
  'terms.title': '利用規約',
  'terms.h1': 'ワークスペースおよび課金規約',
  'terms.body1': '認証情報の安全な管理および送信するブリーフ内容の責任は利用者に帰属します。',
  'terms.body2': 'クレジットは検証済み決済完了後に付与され、ジョブ実行時に台帳へ記録されます。',
  'terms.body3': 'シミュレーションおよびサンドボックス取引は実決済と厳密に分離されます。',
  'terms.back': '概要に戻る',
  'login.title': 'ログイン',
  'login.description': 'ログインまたは新規登録してワークスペースとクレジット台帳にアクセスします。',
  'login.h1': 'ワークスペースにアクセス',
  'login.fallback': '認証を利用するには JavaScript を有効にしてください。このページは検索インデックス対象外です。',
  'app.title': 'ワークスペース',
  'app.description': 'ジョブ実行、クレジット台帳、課金管理のための非公開ワークスペースです。',
  'app.h1': 'アカウントワークスペース',
  'app.fallback': '残高と履歴を表示するには JavaScript を有効にしてください。このページは常に noindex, nofollow です。',
  'notFound.eyebrow': '404',
  'notFound.title': 'ページが見つかりません',
  'notFound.description': '指定されたページは見つかりませんでした。',
  'notFound.h1': 'このページは存在しません',
  'notFound.body': '概要ページまたは料金プランへお戻りください。',
  'notFound.backHome': '概要に戻る',
}

export const SAAS_MESSAGES: Record<string, SaasMessages> = {
  en: EN,
  'zh-CN': ZH_CN,
  ja: JA,
}

export function getSaasMessages(locale: string): SaasMessages {
  if (locale in SAAS_MESSAGES) return SAAS_MESSAGES[locale]
  const base = locale.split('-')[0]
  const matched = Object.keys(SAAS_MESSAGES).find((key) => key.split('-')[0] === base)
  return matched ? SAAS_MESSAGES[matched] : EN
}
