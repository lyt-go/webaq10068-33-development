import * as filtr from './filtr'
import * as domain from './domain'
import * as script from './script'
import * as csp from './csp'
import * as evidence from './evidence'
import * as violation from './violation'
import * as inject from './inject'
import * as sandbox from './sandbox'
import * as iframe from './iframe'
import * as cookie from './cookie'
import * as redirect from './redirect'
import * as form from './form'
import * as storage from './storage'
import * as worker from './worker'
import * as evalDomain from './eval'
import * as nav from './nav'
import * as protoc from './protoc'
import * as hash from './hash'
import * as sink from './sink'

const DOMAINS = {
  filtr,
  domain,
  script,
  csp,
  violation,
  evidence,
  inject,
  sandbox,
  iframe,
  cookie,
  redirect,
  form,
  storage,
  worker,
  eval: evalDomain,
  nav,
  protoc,
  hash,
  sink,
}

export function domainFor(key: string) {
  const domain = DOMAINS[key as keyof typeof DOMAINS]
  if (!domain) throw new Error(`没有登记名为 ${key} 的本地领域模块`)
  return domain
}
