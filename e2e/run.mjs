// エミュレーター上で、実際の画面操作により主要機能を確認する。実行：npm run test:e2e
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { designData } from './design-data.mjs'

const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
const { getFirestore, FieldValue } = require('firebase-admin/firestore')
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
const adb = getFirestore(initializeApp({ projectId: 'demo-moneysimulater' }))

const SHOTS = new URL('./screenshots/', import.meta.url).pathname
mkdirSync(SHOTS, { recursive: true })
await build({ mode: 'emulator', logLevel: 'error', build: { outDir: 'dist-e2e' } })
const server = await preview({ mode: 'emulator', logLevel: 'error', build: { outDir: 'dist-e2e' }, preview: { port: 4179, host: '127.0.0.1' } })
const URL_ = 'http://127.0.0.1:4179'
const browser = await chromium.launch()
const errors = []
async function open(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', ...options })
  ctx.setDefaultTimeout(10000)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  return { ctx, page }
}
let passed = 0
async function step(name, fn) {
  try { await fn(); passed++; console.log(`✓ ${name}`) } catch (e) { await page.screenshot({ path: `${SHOTS}failed.png` }); console.error(`✗ ${name}`, page.url(), errors.slice(0, 5)); throw e }
}
let { ctx, page } = await open()
const go = async (path) => { await page.goto(URL_ + path) }
const tap = (name, role = 'button', exact = true) => page.getByRole(role, { name, exact }).click()
const fill = (label, v) => page.getByLabel(label, { exact: true }).fill(String(v))
const save = async (toast) => { await tap('保存する'); await page.getByText(toast).waitFor() }
const see = (t) => page.getByText(t, { exact: true }).first().waitFor()
const userDocs = async (c) => (await adb.collection(`users/${uid}/${c}`).get()).docs.map((d) => d.data())
let uid = ''

try {
  await step('許可されていないアカウントは利用できない', async () => {
    await go('/'); await tap('Googleでログイン')
    await see('このアカウントでは利用できません')
    assert.equal((await adb.collection('users').get()).size, 0)
    await adb.doc('allowedUsers/example@gmail.com').set({})
    await tap('別のアカウントでログイン')
    await page.getByRole('button', { name: 'Googleでログイン' }).waitFor()
    errors.length = 0 // 拒否されたときの想定内のログ
  })
  await step('Google アカウントでログインし、初回登録できる', async () => {
    await go('/')
    await page.getByRole('button', { name: 'Googleでログイン' }).waitFor()
    await page.screenshot({ path: `${SHOTS}login.png` })
    await tap('Googleでログイン')
    await fill('年間貯蓄目標（個人）', 2000000)
    await page.screenshot({ path: `${SHOTS}onboarding.png` })
    await tap('はじめる')
    await page.getByText('登録しました').waitFor()
    await see('純資産総額')
    uid = (await adb.collection('users').get()).docs.at(-1).id
    assert.equal((await adb.doc(`users/${uid}`).get()).data().annualSavingsGoal, 2000000)
  })
  await step('月次収支を登録・編集でき、個人と共有が混ざらない', async () => {
    await go('/finance/input')
    await fill('給与', 400000); await fill('副収入', 20000); await fill('住居費', 95000); await fill('食費', 60000)
    await save(/収支を保存しました/)
    await go('/finance')
    await see('¥420,000'); await see('¥155,000')
    await tap('入力する')
    await fill('食費', 65000)
    await save(/収支を保存しました/)
    await see('¥160,000')
    await go('/finance/input?scope=shared')
    await page.getByLabel('その他', { exact: true }).first().fill('100000')
    await save(/収支を保存しました/)
    const docs = await userDocs('monthlyFinances')
    assert.deepEqual(docs.map((d) => [d.visibility, d.incomeTotal, d.expenseTotal]).sort(), [['private', 420000, 160000], ['shared', 100000, 0]])
    await go('/')
    await see('¥260,000')
  })
  await step('入力途中の内容が、画面を閉じても残る', async () => {
    await go('/assets/new')
    await fill('資産名', '下書き銀行'); await fill('金額', 1234)
    await page.reload()
    await see('入力途中の内容を復元しました')
    assert.equal(await page.getByLabel('金額', { exact: true }).inputValue(), '1,234')
    await tap('破棄')
    assert.equal(await page.getByLabel('資産名').inputValue(), '')
  })
  const addHolding = async (path, tab, label, name, amountLabel, amount, type) => {
    await go(path); await tap(tab, 'tab')
    if (type) { await page.getByRole('button', { name: /^種類/ }).click(); await page.getByRole('dialog').getByRole('button', { name: type }).click() }
    await fill(label, name); await fill(amountLabel, amount); await save(/を保存しました/)
  }
  await step('個人・共有の資産と負債を登録でき、純資産が正しい', async () => {
    await addHolding('/assets/new', '個人資産', '資産名', '個人の預金', '金額', 3000000)
    await addHolding('/assets/new', '個人資産', '資産名', '個人の NISA', '金額', 1000000, 'NISA')
    await addHolding('/assets/new', '共有資産', '資産名', '夫婦の口座', '金額', 5000000)
    await addHolding('/liabilities/new', '個人負債', '負債名', 'カード', '残高', 200000, 'カードローン')
    await addHolding('/liabilities/new', '共有負債', '負債名', '住宅ローン', '残高', 1500000)
    await go('/')
    for (const v of ['¥4,000,000', '¥5,000,000', '¥200,000', '¥1,500,000', '¥3,800,000', '¥3,500,000', '¥7,300,000']) await see(v)
    await go('/assets')
    await see('個人純資産')
    await tap('共有'); await see('資産構成（共有）'); assert.equal(await page.getByText('¥3,800,000').count(), 0)
  })
  await step('資産を編集・削除でき、集計に反映される', async () => {
    await go('/assets?tab=assets')
    await page.getByRole('button', { name: /夫婦の口座/ }).click()
    await fill('金額', 5500000); await save('資産を保存しました')
    await go('/'); await see('¥7,800,000')
    await go('/assets?tab=assets')
    await page.getByRole('button', { name: /個人の NISA/ }).click()
    await tap('この資産を削除'); await tap('削除する'); await page.getByText('削除しました').waitFor()
    await go('/'); await see('¥6,800,000')
    assert.equal((await userDocs('assets')).length, 2)
  })
  await step('予算を設定し、実績と比べられる', async () => {
    await go('/finance/budget')
    await fill('収入目標', 400000); await fill('支出予算', 150000); await fill('貯蓄目標', 250000); await save('予算を保存しました')
    await go('/finance?tab=budget'); await page.getByText('予算を ¥10,000 超過').waitFor()
  })
  await step('シミュレーションに個人・共有とライフイベントが反映される', async () => {
    const next = new Date(); next.setFullYear(next.getFullYear() + 1)
    await go('/simulation/event/new'); await tap('共有', 'tab')
    await fill('イベント名', '車の買い替え'); await fill('実施予定時期', next.toISOString().slice(0, 7)); await fill('予定金額', 2000000); await save('ライフイベントを保存しました')
    await go('/simulation?tab=result')
    // 個人 2,800,000 + 260,000×60、共有 4,000,000 + 100,000×60 − 2,000,000
    for (const v of ['¥18,400,000', '¥8,000,000', '¥26,400,000', '-¥2,000,000']) await see(v)
  })
  await step('条件を変えると試算がその場で更新され、シナリオを追加・削除できる', async () => {
    await go('/simulation/scenario/new')
    await fill('シナリオ名', '楽観シナリオ')
    await page.getByRole('button', { name: /増加/ }).nth(1).click()
    await fill('生活費の増減（月）', 10000)
    await see('+¥600,000')
    await save('シナリオを保存しました')
    await go('/simulation'); await see('¥27,000,000')
    await page.getByRole('button', { name: 'シナリオを編集' }).nth(1).click()
    await tap('このシナリオを削除'); await tap('削除する'); await page.getByText('削除しました').waitFor()
  })
  await step('ご祝儀を登録し、お返しの対応状況を管理できる', async () => {
    await go('/gifts/new')
    await fill('贈り主の名前', '田中 太郎'); await tap('結婚祝い'); await fill('金額', 50000); await save('保存しました')
    await go('/gifts?tab=pending'); await page.getByRole('button', { name: /田中 太郎 様/ }).click()
    await fill('お返しの内容', 'カタログギフト'); await fill('お返しの金額', 20000); await save('お返しの状況を保存しました')
    await go('/gifts?tab=pending'); await see('未対応のお返しはありません')
    await go('/gifts/new'); await page.getByLabel('贈り主', { exact: true }).selectOption({ label: '田中 太郎（個人）' })
    await fill('イベント名', '新築祝い'); await fill('品物の内容', '花瓶'); await save('保存しました')
    await go('/gifts?tab=senders'); await page.getByText('個人・2回・未対応1件').waitFor()
    // 家計の収入には計上しない
    assert.equal((await userDocs('monthlyFinances')).find((d) => d.visibility === 'private').incomeTotal, 420000)
  })
  await step('カテゴリを追加・非表示にできる', async () => {
    await go('/finance/categories'); await tap('＋ カテゴリを追加')
    await page.getByLabel('カテゴリ名').last().fill('ペット'); await save('カテゴリを保存しました')
    await go('/finance/input'); await page.getByLabel('ペット').waitFor()
  })
  await step('オフラインで保存した内容が、接続後に送信される', async () => {
    await go('/finance'); await tap('入力する'); await page.getByLabel('食費').waitFor()
    await ctx.setOffline(true)
    await fill('食費', 70000); await tap('保存する'); await page.getByText(/端末に保存しました/).waitFor()
    await ctx.setOffline(false)
    for (let i = 0; i < 40; i++) {
      if ((await userDocs('monthlyFinances')).find((d) => d.visibility === 'private').expenses.food === 70000) return
      await new Promise((r) => setTimeout(r, 500))
    }
    assert.fail('送信されませんでした')
  })
  await step('バックアップし、変更後に復元できる', async () => {
    await go('/settings/backup'); await tap('今すぐバックアップ'); await page.getByText('バックアップしました', { exact: true }).waitFor({ timeout: 30000 }); await see('成功')
    await adb.doc(`users/${uid}`).update({ displayName: '変更後' })
    for (const d of (await adb.collection(`users/${uid}/assets`).get()).docs) await d.ref.delete()
    await go('/settings/restore'); await page.getByRole('button', { name: /手動/ }).click(); await tap('復元する')
    await page.getByText(/件を復元しました/).waitFor({ timeout: 30000 })
    assert.equal((await userDocs('assets')).length, 2)
    await go('/settings'); await see('山田 太郎')
  })
  await step('ログアウトすると、端末にデータが残らない', async () => {
    await go('/settings'); await tap('ログアウト'); await page.getByRole('dialog').getByRole('button', { name: 'ログアウト' }).click()
    await page.getByRole('button', { name: 'Googleでログイン' }).waitFor()
    assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('draft:')).length), 0)
  })
  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|offline|Could not reach/i.test(e)), [], '画面エラー')
  await ctx.close()

  // ---- 添付デザインと同じ金額・同じ日付で撮影 ----
  ;({ ctx, page } = await open())
  await page.clock.setFixedTime(new Date('2024-05-20T09:41:00+09:00'))
  const root = adb.doc(`users/${uid}`)
  for (const c of await root.listCollections()) for (const d of (await c.get()).docs) await d.ref.delete()
  const { profile, collections } = designData()
  await root.update(profile)
  const meta = { ownerUid: uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }
  for (const [c, docs] of Object.entries(collections)) for (const [id, d] of Object.entries(docs)) await root.collection(c).doc(id).set({ ...meta, ...d })
  await go('/'); await tap('Googleでログイン'); await see('純資産総額')
  const screens = {
    home: '/', finance: '/finance', assets: '/assets', simulation: '/simulation', 'asset-form': '/assets/new', gifts: '/gifts', reports: '/reports', settings: '/settings',
    'finance-input': '/finance/input', budget: '/finance?tab=budget', 'budget-form': '/finance/budget', history: '/finance?tab=history', 'assets-list': '/assets?tab=assets', trend: '/assets?tab=trend',
    'simulation-result': '/simulation?tab=result', scenario: '/simulation/scenario/base', event: '/simulation/event/new', 'gifts-pending': '/gifts?tab=pending', senders: '/gifts?tab=senders',
    'gift-form': '/gifts/new', 'gift-return': '/gifts/g1/return', 'reports-assets': '/reports?tab=assets', 'reports-rate': '/reports?tab=rate', backup: '/settings/backup', notifications: '/notifications',
  }
  await step('全画面が 390px・320px で横にはみ出さない', async () => {
    for (const [name, path] of Object.entries(screens)) {
      await go(path); await page.locator('main.screen').waitFor()
      await page.screenshot({ path: `${SHOTS}${name}.png` })
      await page.screenshot({ path: `${SHOTS}${name}-full.png`, fullPage: true })
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 })
        const over = await page.evaluate(() => {
          const w = document.documentElement.clientWidth
          return [...document.querySelectorAll('main *')].filter((e) => !e.closest('.sr') && e.getBoundingClientRect().right > w + 1).map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 20)}`)
        })
        assert.deepEqual(over, [], `${name} ${width}px`)
      }
    }
  })
  console.log(`\n${passed} 項目すべて合格`)
} finally {
  await browser.close()
  await server.close()
}
process.exit(0)
