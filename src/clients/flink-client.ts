import OpenApiPkg, { $OpenApiUtil } from '@alicloud/openapi-core'
import VervericaPkg, * as $Ververica from '@alicloud/ververica20220718'
import type { JsonValue } from '@deepseek-ai/dsh-tools'
import { resolveFlinkConfig, type Config, type ResolvedFlinkConfig } from '../config.js'
import {
  buildPrivateCloudHeaders,
  createPopOpenApiConfig,
  createPopRuntimeOptions,
  formatPopError,
  toLosslessJson,
} from './pop-helper.js'

type VervericaClientClass = typeof VervericaPkg.default
type OpenApiClientClass = typeof OpenApiPkg.default
type VervericaSdkClient = InstanceType<VervericaClientClass>
type OpenApiSdkClient = InstanceType<OpenApiClientClass>

function unwrapCjsDefault<T>(mod: unknown): T {
  if (typeof mod === 'function') return mod as T
  const candidate = (mod as { default?: T })?.default
  return (candidate ?? mod) as T
}

const VervericaClientCtor = unwrapCjsDefault<VervericaClientClass>(VervericaPkg)
const OpenApiClientCtor = unwrapCjsDefault<OpenApiClientClass>(OpenApiPkg)

export interface FlinkScopeSelector {
  /** Ververica (VVP) Workspace ID（FOAS 模式下忽略） */
  workspace?: string
  /** Ververica Namespace 或 FOAS ProjectName */
  namespace?: string
}

export interface FlinkListJobsParams extends FlinkScopeSelector {
  name?: string
  status?: string
  executionMode?: 'STREAMING' | 'BATCH'
  jobType?: string
  folderId?: number
  pageIndex?: number
  pageSize?: number
}

export interface FlinkGetJobParams extends FlinkScopeSelector {
  /** VVP DeploymentId 或 FOAS JobName */
  jobId: string
  /** VVP 模式下是否同时拉取该 Deployment 下的实例运行列表 */
  includeInstances?: boolean
}

export interface FlinkCreateJobParams extends FlinkScopeSelector {
  name: string
  description?: string
  kind?: 'SQLSCRIPT' | 'JAR'
  executionMode?: 'STREAMING' | 'BATCH'
  /** SQL 作业脚本内容（kind=SQLSCRIPT 或 FOAS SQL 作业必填） */
  sqlScript?: string
  /** JAR 作业 URI（kind=JAR 时使用） */
  jarUri?: string
  /** JAR 作业主类名 */
  entryClass?: string
  /** JAR 作业启动参数 */
  mainArgs?: string
  /** 附加依赖 URI 列表 */
  additionalDependencies?: string[]
  /** VVP 引擎版本（如 vvr-8.0.5-flink-1.17） */
  engineVersion?: string
  /** VVP 部署目标队列/集群名称（如 default-queue），以及模式（PER_JOB / SESSION） */
  deploymentTargetName?: string
  deploymentTargetMode?: 'PER_JOB' | 'SESSION'
  /** 自定义 Flink 参数字典（如 {"execution.checkpointing.interval":"60s"}） */
  flinkConf?: Record<string, string>
  /** FOAS 专用：目录 ID、集群 ID、队列名、属性 JSON */
  foasFolderId?: number
  foasClusterId?: string
  foasQueueName?: string
  foasPackages?: string
}

export interface FlinkUpdateJobParams extends FlinkScopeSelector {
  /** VVP DeploymentId 或 FOAS JobName */
  jobId: string
  name?: string
  description?: string
  sqlScript?: string
  jarUri?: string
  entryClass?: string
  mainArgs?: string
  additionalDependencies?: string[]
  engineVersion?: string
  flinkConf?: Record<string, string>
}

export interface FlinkStartJobParams extends FlinkScopeSelector {
  /** VVP DeploymentId 或 FOAS JobName */
  jobId: string
  /** 状态恢复策略：NONE（无状态启动）、LATEST_STATE（最新状态）、LATEST_SAVEPOINT、FROM_SAVEPOINT */
  restoreStrategy?: 'NONE' | 'LATEST_STATE' | 'LATEST_SAVEPOINT' | 'FROM_SAVEPOINT'
  savepointId?: string
  allowNonRestoredState?: boolean
  /** 无状态启动时的消费起始毫秒时间戳 */
  jobStartTimeInMs?: number
}

export interface FlinkStopJobParams extends FlinkScopeSelector {
  /** VVP JobInstanceId（运行实例 ID，若传了 DeploymentId 且未找到将自动定位运行中实例）或 FOAS JobName */
  jobId: string
  /** VVP 停止策略：STOP_WITH_SAVEPOINT（推荐，打快照停止）、NONE（直接停止）、STOP_WITH_DRAIN（排空终止） */
  stopStrategy?: 'STOP_WITH_SAVEPOINT' | 'NONE' | 'STOP_WITH_DRAIN'
  /** FOAS 专用实例 ID（可选，用于停止指定 FOAS 实例） */
  foasInstanceId?: number
}

export interface FlinkValidateSqlParams extends FlinkScopeSelector {
  statement: string
  batchMode?: boolean
  versionName?: string
  additionalDependencies?: string[]
  flinkConfiguration?: Record<string, string>
}

export class PrivateFlinkClient {
  private vvpClient?: VervericaSdkClient
  private foasClient?: OpenApiSdkClient

  constructor(
    private readonly rawConfig: Config,
    private readonly injectedClients?: {
      vvp?: VervericaSdkClient
      foas?: OpenApiSdkClient
    },
  ) {}

  private getResolved(): ResolvedFlinkConfig {
    return resolveFlinkConfig(this.rawConfig)
  }

  private getVvpClient(resolved: ResolvedFlinkConfig): VervericaSdkClient {
    if (this.injectedClients?.vvp) return this.injectedClients.vvp
    if (!this.vvpClient) {
      this.vvpClient = new VervericaClientCtor(createPopOpenApiConfig(resolved))
    }
    return this.vvpClient
  }

  private getFoasClient(resolved: ResolvedFlinkConfig): OpenApiSdkClient {
    if (this.injectedClients?.foas) return this.injectedClients.foas
    if (!this.foasClient) {
      this.foasClient = new OpenApiClientCtor(createPopOpenApiConfig(resolved))
    }
    return this.foasClient
  }

  private resolveVvpScope(
    input: FlinkScopeSelector,
    resolved: ResolvedFlinkConfig,
  ): { workspace: string; namespace: string } {
    const workspace = input.workspace?.trim() || resolved.defaultWorkspace
    const namespace = input.namespace?.trim() || resolved.defaultNamespace
    if (!workspace || !namespace) {
      throw new Error(
        'Ververica (VVP) 模式需要同时提供 `workspace` 与 `namespace`（可在调用参数中传入，或在插件 `config.flink` 中配置 `defaultWorkspace` / `defaultNamespace`）。',
      )
    }
    return { workspace, namespace }
  }

  private resolveFoasProject(
    input: FlinkScopeSelector,
    resolved: ResolvedFlinkConfig,
  ): string {
    const projectName = input.namespace?.trim() || resolved.defaultNamespace
    if (!projectName) {
      throw new Error(
        'FOAS 模式需要提供项目名 `namespace`（即 FOAS ProjectName，也可在 `config.flink.defaultNamespace` 中配置默认值）。',
      )
    }
    return projectName
  }

  private async invokeFoas(
    resolved: ResolvedFlinkConfig,
    spec: {
      action: string
      method: 'GET' | 'POST' | 'PUT' | 'DELETE'
      pathname: string
      query?: Record<string, string | undefined>
      body?: Record<string, unknown>
    },
  ): Promise<JsonValue> {
    const client = this.getFoasClient(resolved)
    const runtime = createPopRuntimeOptions(resolved)
    const commonHeaders = buildPrivateCloudHeaders(resolved)

    const cleanQuery: Record<string, string> = {}
    for (const [k, v] of Object.entries(spec.query ?? {})) {
      if (v !== undefined && v !== '') {
        cleanQuery[k] = v
      }
    }

    const cleanBody: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(spec.body ?? {})) {
      if (v !== undefined) {
        cleanBody[k] = v
      }
    }

    if (resolved.foasStyle === 'RPC') {
      const rpcQuery: Record<string, string> = { ...cleanQuery }
      for (const [k, v] of Object.entries(cleanBody)) {
        rpcQuery[k] = typeof v === 'string' ? v : JSON.stringify(v)
      }
      const req = new $OpenApiUtil.OpenApiRequest({
        headers: commonHeaders,
        query: rpcQuery,
      })
      const resp = await client.doRPCRequest(
        spec.action,
        '2018-11-11',
        resolved.protocol,
        spec.method === 'GET' ? 'GET' : 'POST',
        'AK',
        'json',
        req,
        runtime,
      )
      return toLosslessJson(resp.body ?? resp)
    }

    const hasBody = Object.keys(cleanBody).length > 0
    const req = new $OpenApiUtil.OpenApiRequest({
      headers: commonHeaders,
      query: cleanQuery,
      body: hasBody ? cleanBody : undefined,
    })
    const resp = hasBody
      ? await client.doROARequestWithForm(
          spec.action,
          '2018-11-11',
          resolved.protocol,
          spec.method,
          'AK',
          spec.pathname,
          'json',
          req,
          runtime,
        )
      : await client.doROARequest(
          spec.action,
          '2018-11-11',
          resolved.protocol,
          spec.method,
          'AK',
          spec.pathname,
          'json',
          req,
          runtime,
        )
    return toLosslessJson(resp.body ?? resp)
  }

  async listJobs(params: FlinkListJobsParams = {}): Promise<JsonValue> {
    const resolved = this.getResolved()
    try {
      if (resolved.engine === 'foas') {
        if (!params.namespace && !resolved.defaultNamespace) {
          return await this.invokeFoas(resolved, {
            action: 'ListProject',
            method: 'GET',
            pathname: '/api/v2/projects',
            query: {
              projectName: params.name,
              pageIndex: String(params.pageIndex ?? 1),
              pageSize: String(params.pageSize ?? 20),
            },
          })
        }
        const projectName = this.resolveFoasProject(params, resolved)
        return await this.invokeFoas(resolved, {
          action: 'ListJob',
          method: 'GET',
          pathname: `/api/v2/projects/${encodeURIComponent(projectName)}/jobs`,
          query: {
            projectName,
            jobName: params.name,
            jobType: params.jobType,
            folderId: params.folderId !== undefined ? String(params.folderId) : undefined,
            pageIndex: String(params.pageIndex ?? 1),
            pageSize: String(params.pageSize ?? 20),
          },
        })
      }

      const { workspace, namespace } = this.resolveVvpScope(params, resolved)
      const runtime = createPopRuntimeOptions(resolved, { workspace })
      const headers = new $Ververica.ListDeploymentsHeaders({
        commonHeaders: buildPrivateCloudHeaders(resolved),
        workspace,
      })
      const req = new $Ververica.ListDeploymentsRequest({
        name: params.name,
        status: params.status,
        executionMode: params.executionMode,
        pageIndex: params.pageIndex ?? 1,
        pageSize: params.pageSize ?? 20,
      })
      const resp = await this.getVvpClient(resolved).listDeploymentsWithOptions(
        namespace,
        req,
        headers,
        runtime,
      )
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, `Flink(${resolved.engine}).ListJobs`)
    }
  }

  async getJob(params: FlinkGetJobParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    try {
      if (resolved.engine === 'foas') {
        const projectName = this.resolveFoasProject(params, resolved)
        return await this.invokeFoas(resolved, {
          action: 'GetJob',
          method: 'GET',
          pathname: `/api/v2/projects/${encodeURIComponent(projectName)}/jobs/${encodeURIComponent(params.jobId)}`,
          query: {
            projectName,
            jobName: params.jobId,
          },
        })
      }

      const { workspace, namespace } = this.resolveVvpScope(params, resolved)
      const runtime = createPopRuntimeOptions(resolved, { workspace })
      const commonHeaders = buildPrivateCloudHeaders(resolved)
      const client = this.getVvpClient(resolved)

      const depResp = await client.getDeploymentWithOptions(
        namespace,
        params.jobId,
        new $Ververica.GetDeploymentHeaders({ commonHeaders, workspace }),
        runtime,
      )

      if (!params.includeInstances) {
        return toLosslessJson(depResp.body)
      }

      const jobsResp = await client.listJobsWithOptions(
        namespace,
        new $Ververica.ListJobsRequest({
          deploymentId: params.jobId,
          pageIndex: 1,
          pageSize: 10,
        }),
        new $Ververica.ListJobsHeaders({ commonHeaders, workspace }),
        runtime,
      )

      return {
        deployment: toLosslessJson(depResp.body),
        instances: toLosslessJson(jobsResp.body),
      }
    } catch (err) {
      throw formatPopError(err, `Flink(${resolved.engine}).GetJob`)
    }
  }

  async createJob(params: FlinkCreateJobParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    const kind = params.kind ?? 'SQLSCRIPT'

    if (kind === 'SQLSCRIPT' && !params.sqlScript) {
      throw new Error('创建 SQL 流作业时必须提供 `sqlScript`。')
    }
    if (kind === 'JAR' && !params.jarUri) {
      throw new Error('创建 JAR 流作业时必须提供 `jarUri`。')
    }

    try {
      if (resolved.engine === 'foas') {
        const projectName = this.resolveFoasProject(params, resolved)
        return await this.invokeFoas(resolved, {
          action: 'CreateJob',
          method: 'POST',
          pathname: `/api/v2/projects/${encodeURIComponent(projectName)}/jobs`,
          query: { projectName },
          body: {
            projectName,
            jobName: params.name,
            jobType: kind === 'JAR' ? 'FLINK_JAR' : 'FLINK_SQL',
            code: params.sqlScript ?? '',
            description: params.description,
            engineVersion: params.engineVersion,
            clusterId: params.foasClusterId,
            queueName: params.foasQueueName,
            folderId: params.foasFolderId,
            packages: params.foasPackages,
            properties: params.flinkConf ? JSON.stringify(params.flinkConf) : undefined,
          },
        })
      }

      const { workspace, namespace } = this.resolveVvpScope(params, resolved)
      const runtime = createPopRuntimeOptions(resolved, { workspace })
      const headers = new $Ververica.CreateDeploymentHeaders({
        commonHeaders: buildPrivateCloudHeaders(resolved),
        workspace,
      })

      const artifact =
        kind === 'JAR'
          ? new $Ververica.Artifact({
              kind: 'JAR',
              jarArtifact: new $Ververica.JarArtifact({
                jarUri: params.jarUri,
                entryClass: params.entryClass,
                mainArgs: params.mainArgs,
                additionalDependencies: params.additionalDependencies,
              }),
            })
          : new $Ververica.Artifact({
              kind: 'SQLSCRIPT',
              sqlArtifact: new $Ververica.SqlArtifact({
                sqlScript: params.sqlScript,
                additionalDependencies: params.additionalDependencies,
              }),
            })

      const deploymentTarget = params.deploymentTargetName
        ? new $Ververica.BriefDeploymentTarget({
            mode: params.deploymentTargetMode ?? 'PER_JOB',
            name: params.deploymentTargetName,
          })
        : undefined

      const deployment = new $Ververica.Deployment({
        name: params.name,
        namespace,
        workspace,
        description: params.description,
        executionMode: params.executionMode ?? 'STREAMING',
        engineVersion: params.engineVersion,
        artifact,
        deploymentTarget,
        flinkConf: params.flinkConf,
      })

      const resp = await this.getVvpClient(resolved).createDeploymentWithOptions(
        namespace,
        new $Ververica.CreateDeploymentRequest({ body: deployment }),
        headers,
        runtime,
      )
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, `Flink(${resolved.engine}).CreateJob`)
    }
  }

  async updateJob(params: FlinkUpdateJobParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    try {
      if (resolved.engine === 'foas') {
        const projectName = this.resolveFoasProject(params, resolved)
        return await this.invokeFoas(resolved, {
          action: 'UpdateJob',
          method: 'PUT',
          pathname: `/api/v2/projects/${encodeURIComponent(projectName)}/jobs/${encodeURIComponent(params.jobId)}`,
          query: { projectName, jobName: params.jobId },
          body: {
            projectName,
            jobName: params.jobId,
            code: params.sqlScript,
            description: params.description,
            engineVersion: params.engineVersion,
            properties: params.flinkConf ? JSON.stringify(params.flinkConf) : undefined,
          },
        })
      }

      const { workspace, namespace } = this.resolveVvpScope(params, resolved)
      const runtime = createPopRuntimeOptions(resolved, { workspace })
      const headers = new $Ververica.UpdateDeploymentHeaders({
        commonHeaders: buildPrivateCloudHeaders(resolved),
        workspace,
      })

      let artifact: $Ververica.Artifact | undefined
      if (params.sqlScript !== undefined) {
        artifact = new $Ververica.Artifact({
          kind: 'SQLSCRIPT',
          sqlArtifact: new $Ververica.SqlArtifact({
            sqlScript: params.sqlScript,
            additionalDependencies: params.additionalDependencies,
          }),
        })
      } else if (params.jarUri !== undefined || params.entryClass !== undefined || params.mainArgs !== undefined) {
        artifact = new $Ververica.Artifact({
          kind: 'JAR',
          jarArtifact: new $Ververica.JarArtifact({
            jarUri: params.jarUri,
            entryClass: params.entryClass,
            mainArgs: params.mainArgs,
            additionalDependencies: params.additionalDependencies,
          }),
        })
      }

      const deployment = new $Ververica.Deployment({
        deploymentId: params.jobId,
        name: params.name,
        namespace,
        workspace,
        description: params.description,
        engineVersion: params.engineVersion,
        artifact,
        flinkConf: params.flinkConf,
      })

      const resp = await this.getVvpClient(resolved).updateDeploymentWithOptions(
        namespace,
        params.jobId,
        new $Ververica.UpdateDeploymentRequest({ body: deployment }),
        headers,
        runtime,
      )
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, `Flink(${resolved.engine}).UpdateJob`)
    }
  }

  async startJob(params: FlinkStartJobParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    try {
      if (resolved.engine === 'foas') {
        const projectName = this.resolveFoasProject(params, resolved)
        return await this.invokeFoas(resolved, {
          action: 'StartJob',
          method: 'POST',
          pathname: `/api/v2/projects/${encodeURIComponent(projectName)}/jobs/${encodeURIComponent(params.jobId)}/instances`,
          query: { projectName, jobName: params.jobId },
          body: {
            projectName,
            jobName: params.jobId,
            parameterJson: JSON.stringify({
              restoreStrategy: params.restoreStrategy ?? 'LATEST_STATE',
              savepointId: params.savepointId,
              startTime: params.jobStartTimeInMs,
            }),
          },
        })
      }

      const { workspace, namespace } = this.resolveVvpScope(params, resolved)
      const runtime = createPopRuntimeOptions(resolved, { workspace })
      const headers = new $Ververica.StartJobHeaders({
        commonHeaders: buildPrivateCloudHeaders(resolved),
        workspace,
      })
      const restoreStrategy = new $Ververica.DeploymentRestoreStrategy({
        kind: params.restoreStrategy ?? 'LATEST_STATE',
        savepointId: params.savepointId,
        allowNonRestoredState: params.allowNonRestoredState,
        jobStartTimeInMs: params.jobStartTimeInMs,
      })
      const req = new $Ververica.StartJobRequest({
        body: new $Ververica.StartJobRequestBody({
          deploymentId: params.jobId,
          restoreStrategy,
        }),
      })

      const resp = await this.getVvpClient(resolved).startJobWithOptions(
        namespace,
        req,
        headers,
        runtime,
      )
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, `Flink(${resolved.engine}).StartJob`)
    }
  }

  async stopJob(params: FlinkStopJobParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    try {
      if (resolved.engine === 'foas') {
        const projectName = this.resolveFoasProject(params, resolved)
        const pathname =
          params.foasInstanceId !== undefined
            ? `/api/v2/projects/${encodeURIComponent(projectName)}/jobs/${encodeURIComponent(params.jobId)}/instances/${params.foasInstanceId}`
            : `/api/v2/projects/${encodeURIComponent(projectName)}/jobs/${encodeURIComponent(params.jobId)}/instances`
        return await this.invokeFoas(resolved, {
          action: 'StopJob',
          method: 'DELETE',
          pathname,
          query: {
            projectName,
            jobName: params.jobId,
            instanceId:
              params.foasInstanceId !== undefined ? String(params.foasInstanceId) : undefined,
          },
        })
      }

      const { workspace, namespace } = this.resolveVvpScope(params, resolved)
      const runtime = createPopRuntimeOptions(resolved, { workspace })
      const commonHeaders = buildPrivateCloudHeaders(resolved)
      const headers = new $Ververica.StopJobHeaders({
        commonHeaders,
        workspace,
      })
      const req = new $Ververica.StopJobRequest({
        body: new $Ververica.StopJobRequestBody({
          stopStrategy: params.stopStrategy ?? 'STOP_WITH_SAVEPOINT',
        }),
      })

      const resp = await this.getVvpClient(resolved).stopJobWithOptions(
        namespace,
        params.jobId,
        req,
        headers,
        runtime,
      )
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, `Flink(${resolved.engine}).StopJob`)
    }
  }

  async validateSql(params: FlinkValidateSqlParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    if (resolved.engine === 'foas') {
      throw new Error(
        'FOAS (2018-11-11) 模式暂不支持独立在线 SQL 语法预校验接口，请直接通过 `flink_get_job` / `flink_update_job` 检查脚本。',
      )
    }

    try {
      const { workspace, namespace } = this.resolveVvpScope(params, resolved)
      const runtime = createPopRuntimeOptions(resolved, { workspace })
      const headers = new $Ververica.ValidateSqlStatementHeaders({
        commonHeaders: buildPrivateCloudHeaders(resolved),
        workspace,
      })
      const req = new $Ververica.ValidateSqlStatementRequest({
        body: new $Ververica.SqlStatementWithContext({
          statement: params.statement,
          batchMode: params.batchMode ?? false,
          versionName: params.versionName,
          additionalDependencies: params.additionalDependencies,
          flinkConfiguration: params.flinkConfiguration,
        }),
      })
      const resp = await this.getVvpClient(resolved).validateSqlStatementWithOptions(
        namespace,
        req,
        headers,
        runtime,
      )
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'Flink(ververica).ValidateSqlStatement')
    }
  }
}
