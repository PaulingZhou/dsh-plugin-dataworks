import z from '@deepseek-ai/schemastery'

export type FlinkEngineType = 'ververica' | 'foas'
export type FoasApiStyle = 'ROA' | 'RPC'
export type HttpProtocol = 'HTTPS' | 'HTTP'

export interface EnabledModulesConfig {
  /** 启用空间、表结构元数据与血缘工具集 */
  metadata?: boolean
  /** 启用 DataStudio 数据开发目录、节点代码读写与提交发布工具集 */
  datastudio?: boolean
  /** 启用独立实时计算 Flink (Ververica VVP / FOAS) 工具集 */
  flink?: boolean
}

export interface FlinkConfig {
  /** 实时计算底座类型：ververica (VVP 2022-07-18) 或 foas (飞天早期 FOAS 2018-11-11) */
  engine?: FlinkEngineType
  /** 私有云 Flink OpenAPI 网关域名或 URL（如 ververica.apsara.internal.com） */
  endpoint?: string
  /** 请求协议（未指定时继承顶层 protocol 或从 endpoint URL 自动推断） */
  protocol?: HttpProtocol
  /** 是否忽略自签名 HTTPS 证书校验（未指定时继承顶层 ignoreSSL） */
  ignoreSSL?: boolean
  /** 独立 Flink AccessKey ID（未指定时复用顶层 accessKeyId） */
  accessKeyId?: string
  /** 独立 Flink AccessKey Secret（未指定时复用顶层 accessKeySecret） */
  accessKeySecret?: string
  /** 独立 Flink STS SecurityToken */
  securityToken?: string
  /** Ververica (VVP) 默认 Workspace ID（对应请求头 workspace） */
  defaultWorkspace?: string
  /** Ververica 默认 Namespace 或 FOAS 默认 ProjectName */
  defaultNamespace?: string
  /** FOAS 2018-11-11 网关调用风格：ROA（默认标准路径）或 RPC（部分专有云 POP 代理网关） */
  foasStyle?: FoasApiStyle
}

export interface Config {
  /** 阿里云 / 专有云 AccessKey ID（留空则读取 DATAWORKS_ACCESS_KEY_ID 或 ALIBABA_CLOUD_ACCESS_KEY_ID） */
  accessKeyId?: string
  /** 阿里云 / 专有云 AccessKey Secret（留空则读取 DATAWORKS_ACCESS_KEY_SECRET 或 ALIBABA_CLOUD_ACCESS_KEY_SECRET） */
  accessKeySecret?: string
  /** 可选 STS 临时凭证 SecurityToken */
  securityToken?: string
  /** 私有云/公有云 Region ID（默认 cn-shanghai） */
  regionId?: string
  /** 私有云 DataWorks OpenAPI (2020-05-18) 内网网关域名或完整 URL */
  endpoint?: string
  /** 请求协议：HTTPS 或 HTTP（若 endpoint 含 http:// 或 https:// 前缀会自动识别） */
  protocol?: HttpProtocol
  /** 是否忽略私有云自签名 SSL 证书校验 */
  ignoreSSL?: boolean
  /** 可选自定义根证书 PEM 内容 */
  ca?: string
  /** 飞天专有云 ASCM 组织 ID（自动注入请求头 x-acs-organizationid） */
  organizationId?: string
  /** 飞天专有云 ASCM 资源集 ID（自动注入请求头 x-acs-resourcegroupid） */
  resourceGroupId?: string
  /** 额外附加到所有 POP 请求的自定义 HTTP Header */
  customHeaders?: Record<string, string>
  /** 默认 DataWorks 工作空间数字 ID（调用工具未传 projectId 时兜底） */
  defaultProjectId?: number
  /** 默认 DataWorks 工作空间英文标识（调用工具未传 projectIdentifier 时兜底） */
  defaultProjectIdentifier?: string
  /** 请求读写与连接超时时间（毫秒） */
  timeoutMs?: number
  /** 按需开关各功能模块工具 */
  enabledModules?: EnabledModulesConfig
  /** 独立实时计算 Flink 配置 */
  flink?: FlinkConfig
}

export const Config: z<Config> = z.object({
  accessKeyId: z.string().description('阿里云/私有云 AccessKey ID（可留空并改用环境变量 DATAWORKS_ACCESS_KEY_ID 或 ALIBABA_CLOUD_ACCESS_KEY_ID）'),
  accessKeySecret: z.string().role('secret').description('阿里云/私有云 AccessKey Secret（可留空并改用环境变量 DATAWORKS_ACCESS_KEY_SECRET 或 ALIBABA_CLOUD_ACCESS_KEY_SECRET）'),
  securityToken: z.string().role('secret').description('可选 STS SecurityToken'),
  regionId: z.string().default('cn-shanghai').description('DataWorks / Flink 所在地域 ID'),
  endpoint: z.string().description('私有云 DataWorks OpenAPI (2020-05-18) 内网 POP 域名或地址（如 dataworks.apsara.local）'),
  protocol: z.union(['HTTPS', 'HTTP'] as const).default('HTTPS').description('POP 请求协议（HTTPS 或 HTTP）'),
  ignoreSSL: z.boolean().default(false).description('是否忽略私有云自签名 HTTPS 证书校验'),
  ca: z.string().description('可选私有云根 CA 证书 PEM 字符串'),
  organizationId: z.string().description('飞天专有云组织 ID（自动注入 x-acs-organizationid 请求头）'),
  resourceGroupId: z.string().description('飞天专有云资源集 ID（自动注入 x-acs-resourcegroupid 请求头）'),
  customHeaders: z.dict(z.string()).default({}).description('附加到 POP OpenAPI 请求的自定义 Header 键值对'),
  defaultProjectId: z.number().description('默认 DataWorks 项目空间 ID'),
  defaultProjectIdentifier: z.string().description('默认 DataWorks 项目空间英文名称'),
  timeoutMs: z.number().default(30000).description('OpenAPI 请求超时时间（毫秒）'),
  enabledModules: z.object({
    metadata: z.boolean().default(true).description('启用空间元数据与血缘工具'),
    datastudio: z.boolean().default(true).description('启用 DataStudio 数据开发节点工具'),
    flink: z.boolean().default(true).description('启用独立实时计算 Flink 工具'),
  }).default({ metadata: true, datastudio: true, flink: true }),
  flink: z.object({
    engine: z.union(['ververica', 'foas'] as const).default('ververica').description('实时计算引擎类型：ververica (VVP 2022-07-18) 或 foas (2018-11-11)'),
    endpoint: z.string().description('私有云 Flink OpenAPI 内网网关域名或地址'),
    protocol: z.union(['HTTPS', 'HTTP'] as const).description('Flink 请求协议（默认继承顶层 protocol）'),
    ignoreSSL: z.boolean().description('Flink 请求是否忽略自签名证书（默认继承顶层 ignoreSSL）'),
    accessKeyId: z.string().description('独立 Flink AccessKey ID（默认继承顶层）'),
    accessKeySecret: z.string().role('secret').description('独立 Flink AccessKey Secret（默认继承顶层）'),
    securityToken: z.string().role('secret').description('独立 Flink STS SecurityToken'),
    defaultWorkspace: z.string().description('Ververica VVP 默认 Workspace ID'),
    defaultNamespace: z.string().description('Ververica 默认 Namespace 或 FOAS 默认 ProjectName'),
    foasStyle: z.union(['ROA', 'RPC'] as const).default('ROA').description('FOAS 2018-11-11 网关协议风格（ROA 或 RPC）'),
  }).default({ engine: 'ververica', foasStyle: 'ROA' }),
})

export interface ResolvedDataWorksConfig {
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
  defaultProjectId?: number
  defaultProjectIdentifier?: string
  timeoutMs: number
}

export interface ResolvedFlinkConfig {
  engine: FlinkEngineType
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
  defaultWorkspace?: string
  defaultNamespace?: string
  foasStyle: FoasApiStyle
  timeoutMs: number
}

function parseBoolEnv(val: string | undefined, fallback: boolean): boolean {
  if (val === undefined || val === '') return fallback
  return ['1', 'true', 'yes', 'on'].includes(val.trim().toLowerCase())
}

function parseIntEnv(val: string | undefined): number | undefined {
  if (!val) return undefined
  const parsed = Number.parseInt(val.trim(), 10)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function normalizeEndpointAndProtocol(
  rawEndpoint: string,
  fallbackProtocol: HttpProtocol = 'HTTPS',
): { endpoint: string; protocol: HttpProtocol } {
  const trimmed = rawEndpoint.trim()
  if (/^https:\/\//i.test(trimmed)) {
    return {
      endpoint: trimmed.replace(/^https:\/\//i, '').replace(/\/+$/, ''),
      protocol: 'HTTPS',
    }
  }
  if (/^http:\/\//i.test(trimmed)) {
    return {
      endpoint: trimmed.replace(/^http:\/\//i, '').replace(/\/+$/, ''),
      protocol: 'HTTP',
    }
  }
  return {
    endpoint: trimmed.replace(/\/+$/, ''),
    protocol: fallbackProtocol,
  }
}

export function resolveDataWorksConfig(
  config: Config,
  env: NodeJS.ProcessEnv = process.env,
): ResolvedDataWorksConfig {
  const accessKeyId =
    config.accessKeyId?.trim() ||
    env.DATAWORKS_ACCESS_KEY_ID?.trim() ||
    env.ALIBABA_CLOUD_ACCESS_KEY_ID?.trim() ||
    ''
  const accessKeySecret =
    config.accessKeySecret?.trim() ||
    env.DATAWORKS_ACCESS_KEY_SECRET?.trim() ||
    env.ALIBABA_CLOUD_ACCESS_KEY_SECRET?.trim() ||
    ''

  if (!accessKeyId || !accessKeySecret) {
    throw new Error(
      '缺少 DataWorks AccessKey 配置：请在插件 config 中设置 accessKeyId / accessKeySecret，或设置环境变量 DATAWORKS_ACCESS_KEY_ID / DATAWORKS_ACCESS_KEY_SECRET（兼容 ALIBABA_CLOUD_ACCESS_KEY_ID / ALIBABA_CLOUD_ACCESS_KEY_SECRET）。',
    )
  }

  const regionId =
    config.regionId?.trim() ||
    env.DATAWORKS_REGION_ID?.trim() ||
    env.ALIBABA_CLOUD_REGION_ID?.trim() ||
    'cn-shanghai'

  const rawProtocol = (
    config.protocol ||
    (env.DATAWORKS_PROTOCOL?.trim().toUpperCase() as HttpProtocol | undefined) ||
    'HTTPS'
  ) as HttpProtocol

  const rawEndpoint =
    config.endpoint?.trim() ||
    env.DATAWORKS_ENDPOINT?.trim() ||
    `dataworks.${regionId}.aliyuncs.com`

  const { endpoint, protocol } = normalizeEndpointAndProtocol(rawEndpoint, rawProtocol)

  const ignoreSSL =
    config.ignoreSSL !== undefined
      ? config.ignoreSSL
      : parseBoolEnv(env.DATAWORKS_IGNORE_SSL, false)

  let envHeaders: Record<string, string> = {}
  if (env.DATAWORKS_CUSTOM_HEADERS) {
    try {
      const parsed = JSON.parse(env.DATAWORKS_CUSTOM_HEADERS)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        envHeaders = Object.fromEntries(
          Object.entries(parsed).map(([k, v]) => [k, String(v)]),
        )
      }
    } catch {
      // Ignore malformed JSON in env fallback
    }
  }

  return {
    accessKeyId,
    accessKeySecret,
    securityToken:
      config.securityToken?.trim() ||
      env.DATAWORKS_SECURITY_TOKEN?.trim() ||
      env.ALIBABA_CLOUD_SECURITY_TOKEN?.trim() ||
      undefined,
    regionId,
    endpoint,
    protocol,
    ignoreSSL,
    ca: config.ca || env.DATAWORKS_CA_CERT || undefined,
    organizationId:
      config.organizationId?.trim() ||
      env.APSARA_ORGANIZATION_ID?.trim() ||
      undefined,
    resourceGroupId:
      config.resourceGroupId?.trim() ||
      env.APSARA_RESOURCE_GROUP_ID?.trim() ||
      undefined,
    customHeaders: {
      ...envHeaders,
      ...(config.customHeaders ?? {}),
    },
    defaultProjectId:
      config.defaultProjectId ?? parseIntEnv(env.DATAWORKS_PROJECT_ID),
    defaultProjectIdentifier:
      config.defaultProjectIdentifier?.trim() ||
      env.DATAWORKS_PROJECT_IDENTIFIER?.trim() ||
      undefined,
    timeoutMs: config.timeoutMs ?? parseIntEnv(env.DATAWORKS_TIMEOUT_MS) ?? 30000,
  }
}

export function resolveFlinkConfig(
  config: Config,
  env: NodeJS.ProcessEnv = process.env,
): ResolvedFlinkConfig {
  const flinkCfg = config.flink ?? {}
  const engine: FlinkEngineType =
    flinkCfg.engine ||
    (env.FLINK_ENGINE?.trim().toLowerCase() === 'foas' ? 'foas' : 'ververica')

  const accessKeyId =
    flinkCfg.accessKeyId?.trim() ||
    env.FLINK_ACCESS_KEY_ID?.trim() ||
    config.accessKeyId?.trim() ||
    env.DATAWORKS_ACCESS_KEY_ID?.trim() ||
    env.ALIBABA_CLOUD_ACCESS_KEY_ID?.trim() ||
    ''
  const accessKeySecret =
    flinkCfg.accessKeySecret?.trim() ||
    env.FLINK_ACCESS_KEY_SECRET?.trim() ||
    config.accessKeySecret?.trim() ||
    env.DATAWORKS_ACCESS_KEY_SECRET?.trim() ||
    env.ALIBABA_CLOUD_ACCESS_KEY_SECRET?.trim() ||
    ''

  if (!accessKeyId || !accessKeySecret) {
    throw new Error(
      '缺少实时计算 Flink AccessKey 配置：请在插件 config (或 config.flink) 中设置 accessKeyId / accessKeySecret，或设置环境变量 FLINK_ACCESS_KEY_ID / ALIBABA_CLOUD_ACCESS_KEY_ID。',
    )
  }

  const regionId =
    config.regionId?.trim() ||
    env.FLINK_REGION_ID?.trim() ||
    env.DATAWORKS_REGION_ID?.trim() ||
    env.ALIBABA_CLOUD_REGION_ID?.trim() ||
    'cn-shanghai'

  const baseProtocol = (
    flinkCfg.protocol ||
    (env.FLINK_PROTOCOL?.trim().toUpperCase() as HttpProtocol | undefined) ||
    config.protocol ||
    (env.DATAWORKS_PROTOCOL?.trim().toUpperCase() as HttpProtocol | undefined) ||
    'HTTPS'
  ) as HttpProtocol

  const defaultDomainPrefix = engine === 'foas' ? 'foas' : 'ververica'
  const rawEndpoint =
    flinkCfg.endpoint?.trim() ||
    env.FLINK_ENDPOINT?.trim() ||
    `${defaultDomainPrefix}.${regionId}.aliyuncs.com`

  const { endpoint, protocol } = normalizeEndpointAndProtocol(rawEndpoint, baseProtocol)

  const ignoreSSL =
    flinkCfg.ignoreSSL !== undefined
      ? flinkCfg.ignoreSSL
      : env.FLINK_IGNORE_SSL !== undefined
        ? parseBoolEnv(env.FLINK_IGNORE_SSL, false)
        : config.ignoreSSL !== undefined
          ? config.ignoreSSL
          : parseBoolEnv(env.DATAWORKS_IGNORE_SSL, false)

  return {
    engine,
    accessKeyId,
    accessKeySecret,
    securityToken:
      flinkCfg.securityToken?.trim() ||
      env.FLINK_SECURITY_TOKEN?.trim() ||
      config.securityToken?.trim() ||
      env.ALIBABA_CLOUD_SECURITY_TOKEN?.trim() ||
      undefined,
    regionId,
    endpoint,
    protocol,
    ignoreSSL,
    ca: config.ca || env.DATAWORKS_CA_CERT || undefined,
    organizationId:
      config.organizationId?.trim() ||
      env.APSARA_ORGANIZATION_ID?.trim() ||
      undefined,
    resourceGroupId:
      config.resourceGroupId?.trim() ||
      env.APSARA_RESOURCE_GROUP_ID?.trim() ||
      undefined,
    customHeaders: {
      ...(config.customHeaders ?? {}),
    },
    defaultWorkspace:
      flinkCfg.defaultWorkspace?.trim() ||
      env.FLINK_WORKSPACE?.trim() ||
      undefined,
    defaultNamespace:
      flinkCfg.defaultNamespace?.trim() ||
      env.FLINK_NAMESPACE?.trim() ||
      undefined,
    foasStyle:
      flinkCfg.foasStyle ||
      (env.FLINK_FOAS_STYLE?.trim().toUpperCase() === 'RPC' ? 'RPC' : 'ROA'),
    timeoutMs: config.timeoutMs ?? parseIntEnv(env.DATAWORKS_TIMEOUT_MS) ?? 30000,
  }
}
