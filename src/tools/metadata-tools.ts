import { defineTool, type JsonValue, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { PrivateDataWorksClient } from '../clients/dataworks-client.js'

const JSON_OUTPUT = {
  schema: { type: 'json' } as const,
  render: (_args: unknown, value: JsonValue) => [
    { type: 'text' as const, text: JSON.stringify(value, null, 2) },
  ],
}

export function createMetadataTools(client: PrivateDataWorksClient): ToolDefinition[] {
  return [
    defineTool({
      name: 'dataworks_list_projects',
      description:
        '查询 DataWorks (2020-05-18) 工作空间（项目）列表，返回 projectId、projectIdentifier（空间英文名）与状态信息。',
      parameters: {
        pageNumber: {
          type: 'integer',
          description: '分页页码，从 1 开始，默认 1',
        },
        pageSize: {
          type: 'integer',
          description: '每页条数，默认 20，最大 100',
        },
        resourceManagerResourceGroupId: {
          type: 'string',
          description: '可选资源组 ID 过滤',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.listProjects(args)
      },
    }),

    defineTool({
      name: 'dataworks_get_project',
      description:
        '查询指定 DataWorks 工作空间详情（包括空间环境模式、调度开关、绑定的计算引擎信息等）。未传参数时使用插件配置的默认空间。',
      parameters: {
        projectId: {
          type: 'integer',
          description: 'DataWorks 工作空间数字 ID（与 projectIdentifier 二选一）',
        },
        projectIdentifier: {
          type: 'string',
          description: 'DataWorks 工作空间英文名称（与 projectId 二选一）',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.getProject(args)
      },
    }),

    defineTool({
      name: 'dataworks_list_meta_db_tables',
      description:
        '分页列举 MaxCompute (ODPS) 项目或 EMR 元数据库下的所有数据表及其 tableGuid。',
      parameters: {
        dataSourceType: {
          type: 'string',
          enum: ['odps', 'emr'] as const,
          description: '数据源类型：odps（默认 MaxCompute）或 emr',
        },
        projectName: {
          type: 'string',
          description: 'MaxCompute 项目名（当 dataSourceType=odps 时自动拼接为 odps.<projectName>）',
        },
        appGuid: {
          type: 'string',
          description: '显式指定引擎空间 GUID，例如 odps.my_project',
        },
        clusterId: {
          type: 'string',
          description: 'EMR 集群 ID（仅 dataSourceType=emr 时必填）',
        },
        databaseName: {
          type: 'string',
          description: 'EMR Hive 数据库名（仅 dataSourceType=emr 时使用）',
        },
        pageNumber: {
          type: 'integer',
          description: '页码，默认 1',
        },
        pageSize: {
          type: 'integer',
          description: '每页数量，默认 50，最大 1000',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.listMetaDbTables(args)
      },
    }),

    defineTool({
      name: 'dataworks_get_meta_table_info',
      description:
        '查询数据表基础元数据信息（表注释、负责人、创建时间、最后DDL/数据变更时间、生命周期天数、物理存储大小等）。',
      parameters: {
        tableGuid: {
          type: 'string',
          description: '表全局唯一标识，MaxCompute 表格式为 odps.<maxcompute_project>.<table_name>',
        },
        dataSourceType: {
          type: 'string',
          enum: ['odps', 'emr'] as const,
          description: '数据源类型：odps 或 emr',
        },
        clusterId: {
          type: 'string',
          description: 'EMR 集群 ID（仅查 EMR 表且未传 tableGuid 时必填）',
        },
        databaseName: {
          type: 'string',
          description: 'EMR 数据库名称（仅查 EMR 表时使用）',
        },
        tableName: {
          type: 'string',
          description: 'EMR 表名称（仅查 EMR 表时使用）',
        },
        extension: {
          type: 'boolean',
          description: '是否返回读取次数/收藏数等扩展统计字段，默认 true',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.getMetaTableBasicInfo(args)
      },
    }),

    defineTool({
      name: 'dataworks_get_meta_table_columns',
      description:
        '查询数据表的字段（列）结构明细，包括字段名、字段类型、是否为分区键、是否主键及字段中文注释。',
      parameters: {
        tableGuid: {
          type: 'string',
          description: '表全局唯一标识，例如 odps.dw_prod.dwd_order_di',
        },
        dataSourceType: {
          type: 'string',
          enum: ['odps', 'emr'] as const,
          description: '数据源类型：odps 或 emr',
        },
        clusterId: {
          type: 'string',
          description: 'EMR 集群 ID（EMR 场景）',
        },
        databaseName: {
          type: 'string',
          description: 'EMR 数据库名（EMR 场景）',
        },
        tableName: {
          type: 'string',
          description: 'EMR 表名（EMR 场景）',
        },
        pageNum: {
          type: 'integer',
          description: '页码，默认 1',
        },
        pageSize: {
          type: 'integer',
          description: '每页字段数，默认 100，最大 100',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.getMetaTableColumns(args)
      },
    }),

    defineTool({
      name: 'dataworks_get_meta_table_partitions',
      description:
        '查询分区表的分区列表、各分区记录数、存储量与最后修改时间（常用于核验最新业务日期分区是否已产出）。',
      parameters: {
        tableGuid: {
          type: 'string',
          description: '表全局唯一标识，例如 odps.dw_prod.dwd_order_di',
        },
        dataSourceType: {
          type: 'string',
          enum: ['odps', 'emr'] as const,
          description: '数据源类型：odps 或 emr',
        },
        clusterId: {
          type: 'string',
          description: 'EMR 集群 ID（EMR 场景）',
        },
        databaseName: {
          type: 'string',
          description: 'EMR 数据库名（EMR 场景）',
        },
        tableName: {
          type: 'string',
          description: 'EMR 表名（EMR 场景）',
        },
        sortField: {
          type: 'string',
          enum: ['name', 'modify_time'] as const,
          description: '排序字段：name（按分区名）或 modify_time（按更新时间）',
        },
        sortOrder: {
          type: 'string',
          enum: ['asc', 'desc'] as const,
          description: '排序方向，默认 desc（最新分区在前）',
        },
        pageNumber: {
          type: 'integer',
          description: '页码，默认 1',
        },
        pageSize: {
          type: 'integer',
          description: '每页分区条数，默认 50，最大 100',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.getMetaTablePartitions(args)
      },
    }),

    defineTool({
      name: 'dataworks_get_meta_table_lineage',
      description:
        '查询数据表的表级数据血缘关系。支持查询上游来源表 (up)、下游依赖表 (down)，或同时并发查询上下游完整血缘 (both)。',
      parameters: {
        tableGuid: {
          type: 'string',
          description: '表全局唯一标识，例如 odps.dw_prod.dwd_order_di',
        },
        direction: {
          type: 'string',
          enum: ['up', 'down', 'both'] as const,
          description: '血缘方向：up（上游表）、down（下游表）、both（默认，同时获取上下游）',
        },
        dataSourceType: {
          type: 'string',
          enum: ['odps', 'emr'] as const,
          description: '数据源类型：odps 或 emr',
        },
        clusterId: {
          type: 'string',
          description: 'EMR 集群 ID（EMR 场景）',
        },
        databaseName: {
          type: 'string',
          description: 'EMR 数据库名（EMR 场景）',
        },
        tableName: {
          type: 'string',
          description: 'EMR 表名（EMR 场景）',
        },
        pageSize: {
          type: 'integer',
          description: '单方向返回条数，默认 50，最大 100',
        },
        nextPrimaryKey: {
          type: 'string',
          description: '分页游标（仅在单方向 up 或 down 翻页时传入上次返回的 NextPrimaryKey）',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.getMetaTableLineage(args)
      },
    }),
  ]
}
