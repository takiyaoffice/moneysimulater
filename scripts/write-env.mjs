// `firebase apps:sdkconfig WEB --json` の出力から .env.local を作る（自動公開用）
import { readFileSync, writeFileSync } from 'node:fs'

const [input, output] = process.argv.slice(2)
const config = JSON.parse(readFileSync(input, 'utf8')).result?.sdkConfig
const keys = { API_KEY: 'apiKey', AUTH_DOMAIN: 'authDomain', PROJECT_ID: 'projectId', APP_ID: 'appId' }
const lines = Object.entries(keys).map(([env, key]) => {
  if (!config?.[key]) throw new Error(`Firebase の設定に ${key} がありません`)
  return `VITE_FIREBASE_${env}=${config[key]}`
})
writeFileSync(output, lines.join('\n') + '\n')
