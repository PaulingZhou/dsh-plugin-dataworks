import { defineTool, type JsonValue, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { PrivateFlinkClient } from '../clients/flink-client.js'

const JSON_OUTPUT = {
  schema: { type: 'json' } as const,
  render: (_args: unknown, value: JsonValue) => [
    { type: 'text' as const, text: JSON.stringify(value, null, 2) },
  ],
}

export function createFlinkTools(client: PrivateFlinkClient): ToolDefinition[] {
  return [
    defineTool({
      name: 'flink_list_jobs',
      description:
        '查询独立实时计算 Flink 流/批作业列表（自动适配配置中的 Ververica VVP 2022-07-18 Deployment 或飞天早期 FOAS 2018-11-11 Job）。FOAS 模式下若未传 namespace 则返回项目列表。',
      parameters: {
        workspace: {
          type: 'string',
          description: 'Ververica (VVP) Workspace ID（未传则取默认配置；FOAS 模式忽略）',
        },
        namespace: {
          type: 'string',
          description: 'Ververica Namespace 或 FOAS ProjectName（未传则取默认配置）',
        },
        name: {
          type: 'string',
          description: '按作业名称过滤',
        },
        status: {
          type: 'string',
          description: '按运行状态过滤（如 RUNNING、CANCELLED、FAILED、FINISHED）',
        },
        executionMode: {
          type: 'string',
          enum: ['STREAMING', 'BATCH'] as const,
          description: '执行模式过滤：STREAMING 或 BATCH（VVP 模式支持）',
        },
        folderId: {
          type: 'integer',
          description: 'FOAS 目录 ID 过滤（仅 FOAS 模式）',
        },
        pageIndex: {
          type: 'integer',
          description: '分页页码，从 1 开始，默认 1',
        },
        pageSize: {
          type: 'integer',
          description: '每页条数，默认 20，最大 100',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.listJobs(args)
      },
    }),

    defineTool({
      name: 'flink_get_job',
      description:
        '查询单个 Flink 实时计算作业完整详情（包含 SQL 代码或 JAR 参数、引擎版本、并发资源、Flink 配置及可选的运行实例列表）。',
      parameters: {
        jobId: {
          type: 'string',
          required: true,
          description: 'VVP 模式下为 DeploymentId；FOAS 模式下为 JobName',
        },
        includeInstances: {
          type: 'boolean',
          description:
            'VVP 模式下是否同时拉取该 Deployment 关联的运行实例列表（可获取用于 flink_stop_job 的运行实例 jobId），默认 true',
        },
        workspace: {
          type: 'string',
          description: 'Ververica Workspace ID',
        },
        namespace: {
          type: 'string',
          description: 'Ververica Namespace 或 FOAS ProjectName',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.getJob({
          ...args,
          includeInstances: args.includeInstances ?? true,
        })
      },
    }),

    defineTool({
      name: 'flink_validate_sql',
      description:
        '在 Ververica (VVP) 实时计算平台上对 Flink SQL 语句进行在线语法与元数据校验，提前发现 DDL/DML 语法或连接器配置错误。',
      parameters: {
        statement: {
          type: 'string',
          required: true,
          description: '待校验的完整 Flink SQL 脚本',
        },
        batchMode: {
          type: 'boolean',
          description: '是否为批处理模式 SQL，默认 false（流模式）',
        },
        versionName: {
          type: 'string',
          description: '可选指定校验目标引擎版本（如 vvr-8.0.6-flink-1.17）',
        },
        additionalDependencies: {
          type: 'array',
          items: { type: 'string' },
          description: '附加 UDF / Connector 依赖 URI 列表',
        },
        workspace: {
          type: 'string',
          description: 'Ververica Workspace ID',
        },
        namespace: {
          type: 'string',
          description: 'Ververica Namespace',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.validateSql(args)
      },
    }),

    defineTool({
      name: 'flink_create_job',
      description:
        '在独立实时计算平台（VVP 或 FOAS）创建已部署的 Flink SQL 或 Flink JAR 作业。创建后默认处于未启动状态，需启动时再调用 flink_start_job。',
      parameters: {
        name: {
          type: 'string',
          required: true,
          description: 'Flink 作业名称',
        },
        kind: {
          type: 'string',
          enum: ['SQLSCRIPT', 'JAR'] as const,
          description: '作业类型：SQLSCRIPT（默认，Flink SQL）或 JAR（Flink DataStream JAR）',
        },
        executionMode: {
          type: 'string',
          enum: ['STREAMING', 'BATCH'] as const,
          description: '运行模式：STREAMING（默认流作业）或 BATCH（批作业）',
        },
        sqlScript: {
          type: 'string',
          description: 'Flink SQL 完整脚本（kind=SQLSCRIPT 时必填）',
        },
        jarUri: {
          type: 'string',
          description: 'JAR 包存储 URI（kind=JAR 时必填，如 oss://...）',
        },
        entryClass: {
          type: 'string',
          description: 'JAR 主类全限定名（kind=JAR 时使用）',
        },
        mainArgs: {
          type: 'string',
          description: 'JAR main 方法参数',
        },
        additionalDependencies: {
          type: 'array',
          items: { type: 'string' },
          description: '附加依赖文件 URI 数组',
        },
        description: {
          type: 'string',
          description: '作业备注说明',
        },
        engineVersion: {
          type: 'string',
          description: '指定引擎版本（例如 vvr-8.0.5-flink-1.17）',
        },
        deploymentTargetName: {
          type: 'string',
          description: 'VVP 部署目标队列或 Session 集群名称（如 default-queue）',
        },
        deploymentTargetMode: {
          type: 'string',
          enum: ['PER_JOB', 'SESSION'] as const,
          description: 'VVP 部署模式：PER_JOB（默认单作业独享）或 SESSION（Session 集群）',
        },
        flinkConf: {
          type: 'object',
          additionalProperties: true,
          description: 'Flink 运行参数键值对（例如 {"execution.checkpointing.interval": "60s"}）',
        },
        foasFolderId: {
          type: 'integer',
          description: 'FOAS 目录 ID（仅 FOAS 模式）',
        },
        foasClusterId: {
          type: 'string',
          description: 'FOAS 集群 ID（仅 FOAS 模式）',
        },
        foasQueueName: {
          type: 'string',
          description: 'FOAS 队列名称（仅 FOAS 模式）',
        },
        workspace: {
          type: 'string',
          description: 'Ververica Workspace ID',
        },
        namespace: {
          type: 'string',
          description: 'Ververica Namespace 或 FOAS ProjectName',
        },
      },
      output: JSON_OUTPUT,
      async execute(args) {
        const flinkConf = args.flinkConf
          ? Object.fromEntries(Object.entries(args.flinkConf).map(([k, v]) => [k, String(v)]))
          : undefined
        return await client.createJob({
          ...args,
          flinkConf,
        })
      },
    }),

    defineTool({
      name: 'flink_update_job',
      description:
        '更新已有 Flink 作业的 SQL 脚本、JAR 配置、引擎版本或 Flink 参数（VVP Deployment 或 FOAS Job）。',
      parameters: {
        jobId: {
          type: 'string',
          required: true,
          description: 'VVP DeploymentId 或 FOAS JobName',
        },
        name: {
          type: 'string',
          description: '作业名称',
        },
        description: {
          type: 'string',
          description: '作业备注说明',
        },
        sqlScript: {
          type: 'string',
          description: '更新后的 Flink SQL 脚本',
        },
        jarUri: {
          type: 'string',
          description: '更新后的 JAR URI',
        },
        entryClass: {
          type: 'string',
          description: '更新后的 JAR 主类名',
        },
        mainArgs: {
          type: 'string',
          description: '更新后的 JAR 启动参数',
        },
        additionalDependencies: {
          type: 'array',
          items: { type: 'string' },
          description: '附加依赖 URI 列表',
        },
        engineVersion: {
          type: 'string',
          description: '引擎版本',
        },
        flinkConf: {
          type: 'object',
          additionalProperties: true,
          description: 'Flink 运行参数键值对',
        },
        workspace: {
          type: 'string',
          description: 'Ververica Workspace ID',
        },
        namespace: {
          type: 'string',
          description: 'Ververica Namespace 或 FOAS ProjectName',
        },
      },
      output: JSON_OUTPUT,
      async execute(args) {
        const flinkConf = args.flinkConf
          ? Object.fromEntries(Object.entries(args.flinkConf).map(([k, v]) => [k, String(v)]))
          : undefined
        return await client.updateJob({
          ...args,
          flinkConf,
        })
      },
    }),

    defineTool({
      name: 'flink_start_job',
      description:
        '启动已部署的 Flink 实时计算作业，支持无状态启动 (NONE)、从最新状态恢复 (LATEST_STATE)、从最新快照恢复 (LATEST_SAVEPOINT) 或指定 Savepoint 恢复 (FROM_SAVEPOINT)。',
      parameters: {
        jobId: {
          type: 'string',
          required: true,
          description: 'VVP DeploymentId 或 FOAS JobName',
        },
        restoreStrategy: {
          type: 'string',
          enum: ['LATEST_STATE', 'NONE', 'LATEST_SAVEPOINT', 'FROM_SAVEPOINT'] as const,
          description: '状态恢复方式，默认 LATEST_STATE（首次全新启动可传 NONE）',
        },
        savepointId: {
          type: 'string',
          description: '当 restoreStrategy=FROM_SAVEPOINT 时指定的 Savepoint ID',
        },
        allowNonRestoredState: {
          type: 'boolean',
          description: '恢复状态时是否允许跳过无法映射的算子状态',
        },
        jobStartTimeInMs: {
          type: 'integer',
          description: '当 restoreStrategy=NONE 时指定的源表消费起始毫秒时间戳（13位）',
        },
        workspace: {
          type: 'string',
          description: 'Ververica Workspace ID',
        },
        namespace: {
          type: 'string',
          description: 'Ververica Namespace 或 FOAS ProjectName',
        },
      },
      output: JSON_OUTPUT,
      async execute(args) {
        return await client.startJob(args)
      },
    }),

    defineTool({
      name: 'flink_stop_job',
      description:
        '【运行态变更】停止正在运行的 Flink 实时计算作业实例。VVP 模式下默认采用 STOP_WITH_SAVEPOINT（保存状态快照后停止）。注意 VVP 模式此处 jobId 需传入运行实例 ID（可通过 flink_get_job 的 instances 字段查看）。',
      parameters: {
        jobId: {
          type: 'string',
          required: true,
          description: 'VVP 模式下为运行中的 Job Instance ID；FOAS 模式下为 JobName',
        },
        stopStrategy: {
          type: 'string',
          enum: ['STOP_WITH_SAVEPOINT', 'NONE', 'STOP_WITH_DRAIN'] as const,
          description:
            'VVP 停止策略：STOP_WITH_SAVEPOINT（默认推荐，打快照停止）、NONE（直接取消）、STOP_WITH_DRAIN（永久下线排空窗口）',
        },
        foasInstanceId: {
          type: 'integer',
          description: 'FOAS 模式下可选指定具体运行实例 ID',
        },
        workspace: {
          type: 'string',
          description: 'Ververica Workspace ID',
        },
        namespace: {
          type: 'string',
          description: 'Ververica Namespace 或 FOAS ProjectName',
        },
      },
      output: JSON_OUTPUT,
      async execute(args) {
        return await client.stopJob(args)
      },
    }),
  ]
}
