import * as $dara from '@darabonba/typescript'
import { $OpenApiUtil } from '@alicloud/openapi-core'
import type { JsonValue } from '@deepseek-ai/dsh-tools'
import type { HttpProtocol } from '../config.js'

export interface PopConnectionInput {
  accessKeyId: string
  accessKeySecret: string
  securityToken?: string
  regionId: string
  endpoint: string
  protocol: HttpProtocol
  ignoreSSL: boolean
  ca?: string
  organizationId?: string
  resourceGroupId?: string
  customHeaders: Record<string, string>
  timeoutMs: number
}

export function buildPrivateCloudHeaders(conn: Pick<
  PopConnectionInput,
  'regionId' | 'organizationId' | 'resourceGroupId' | 'customHeaders'
>): Record<string, string> {
  const headers: Record<string, string> = {}

  if (conn.regionId) {
    headers['x-acs-regionid'] = conn.regionId
  }
  if (conn.organizationId) {
    headers['x-acs-organizationid'] = conn.organizationId
  }
  if (conn.resourceGroupId) {
    headers['x-acs-resourcegroupid'] = conn.resourceGroupId
  }

  for (const [key, val] of Object.entries(conn.customHeaders)) {
    if (val !== undefined && val !== '') {
      headers[key] = val
    }
  }

  return headers
}

export function createPopOpenApiConfig(conn: PopConnectionInput): $OpenApiUtil.Config {
  const headers = buildPrivateCloudHeaders(conn)
  return new $OpenApiUtil.Config({
    accessKeyId: conn.accessKeyId,
    accessKeySecret: conn.accessKeySecret,
    securityToken: conn.securityToken,
    regionId: conn.regionId,
    endpoint: conn.endpoint,
    protocol: conn.protocol,
    readTimeout: conn.timeoutMs,
    connectTimeout: conn.timeoutMs,
    ca: conn.ca,
    userAgent: 'dsh-plugin-dataworks/0.1.0 AlibabaCloud-Agent-Skills/custom',
    globalParameters: new $OpenApiUtil.GlobalParameters({
      headers,
    }),
  })
}

export function createPopRuntimeOptions(
  conn: PopConnectionInput,
  extraHeaders?: Record<string, string>,
): $dara.RuntimeOptions {
  const headers = {
    ...buildPrivateCloudHeaders(conn),
    ...(extraHeaders ?? {}),
  }
  return new $dara.RuntimeOptions({
    ignoreSSL: conn.ignoreSSL,
    ca: conn.ca,
    readTimeout: conn.timeoutMs,
    connectTimeout: conn.timeoutMs,
    autoretry: false,
    extendsParameters: new $dara.ExtendsParameters({
      headers,
    }),
  })
}

/**
 * Recursively convert Darabonba SDK Model instances / objects into strict lossless JsonValue
 * required by `@deepseek-ai/dsh-tools` output contract.
 */
export function toLosslessJson(value: unknown): JsonValue {
  if (value === null || value === undefined) {
    return null
  }
  if (typeof value === 'boolean' || typeof value === 'string') {
    return value
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : String(value)
  }
  if (typeof value === 'bigint') {
    return value.toString()
  }
  if (
    typeof value === 'object' &&
    'toMap' in value &&
    typeof (value as { toMap?: unknown }).toMap === 'function'
  ) {
    return toLosslessJson((value as { toMap: () => unknown }).toMap())
  }
  if (Array.isArray(value)) {
    return value.map((item) => toLosslessJson(item))
  }
  if (typeof value === 'object') {
    const out: Record<string, JsonValue> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined && typeof v !== 'function' && typeof v !== 'symbol') {
        out[k] = toLosslessJson(v)
      }
    }
    return out
  }
  return String(value)
}

/**
 * Format Alibaba Cloud Tea / OpenAPI / network errors with private-cloud troubleshooting hints.
 */
export function formatPopError(err: unknown, contextLabel: string): Error {
  if (!(err instanceof Error)) {
    return new Error(`[${contextLabel}] 未知调用异常: ${String(err)}`)
  }

  const anyErr = err as Error & {
    code?: string
    statusCode?: number
    data?: Record<string, unknown>
  }

  const parts: string[] = [`[${contextLabel}] ${anyErr.message}`]
  if (anyErr.code) {
    parts.push(`错误码(Code): ${anyErr.code}`)
  }
  if (anyErr.statusCode) {
    parts.push(`HTTP状态码: ${anyErr.statusCode}`)
  }
  const requestId =
    anyErr.data?.RequestId ?? anyErr.data?.requestId ?? anyErr.data?.['x-acs-request-id']
  if (requestId) {
    parts.push(`RequestId: ${String(requestId)}`)
  }

  const msgLower = `${anyErr.code ?? ''} ${anyErr.message}`.toLowerCase()
  if (
    msgLower.includes('self-signed') ||
    msgLower.includes('unable_to_verify_leaf_signature') ||
    msgLower.includes('dept_zero_self_signed_cert') ||
    msgLower.includes('certificate')
  ) {
    parts.push(
      '排查提示: 私有云网关使用了自签名 HTTPS 证书，请在插件配置中开启 `ignoreSSL: true`、配置根证书 `ca` 或改用内网 `protocol: "HTTP"`。',
    )
  } else if (
    msgLower.includes('enotfound') ||
    msgLower.includes('econnrefused') ||
    msgLower.includes('etimedout')
  ) {
    parts.push(
      '排查提示: 无法连接目标 POP Endpoint，请检查私有云内网域名/VIP 配置 (`endpoint`) 及当前机器的内网/VPN 连通性。',
    )
  } else if (
    msgLower.includes('organization') ||
    msgLower.includes('resourcegroup') ||
    msgLower.includes('ascm')
  ) {
    parts.push(
      '排查提示: 飞天专有云网关校验了 ASCM 组织/资源集上下文，请在插件配置中补充 `organizationId` (x-acs-organizationid) 和 `resourceGroupId` (x-acs-resourcegroupid)。',
    )
  }

  return new Error(parts.join(' | '), { cause: err })
}
