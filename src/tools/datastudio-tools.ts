import { defineTool, type JsonValue, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { PrivateDataWorksClient } from '../clients/dataworks-client.js'

const JSON_OUTPUT = {
  schema: { type: 'json' } as const,
  render: (_args: unknown, value: JsonValue) => [
    { type: 'text' as const, text: JSON.stringify(value, null, 2) },
  ],
}

export function createDataStudioTools(client: PrivateDataWorksClient): ToolDefinition[] {
  return [
    defineTool({
      name: 'dataworks_list_file_types',
      description:
        '查询当前私有云 DataWorks 空间数据开发（DataStudio）所支持的全部节点类型及对应的 fileType (NodeTypeId) 数字编码。在创建新节点或确认画布是否支持扩展引擎节点（如 EMR/Flink）前调用。',
      parameters: {
        projectId: {
          type: 'integer',
          description: 'DataWorks 空间数字 ID（未传则用默认空间）',
        },
        projectIdentifier: {
          type: 'string',
          description: 'DataWorks 空间英文名称（未传则用默认空间）',
        },
        keyword: {
          type: 'string',
          description: '节点类型名称模糊搜索关键字（如 SQL、Shell、EMR、Flink）',
        },
        locale: {
          type: 'string',
          enum: ['zh-CN', 'en-US'] as const,
          description: '名称语言，默认 zh-CN（注意 keyword 语言需与 locale 一致）',
        },
        pageNumber: {
          type: 'integer',
          description: '页码，默认 1',
        },
        pageSize: {
          type: 'integer',
          description: '每页条数，默认 100，最大 100',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.listFileTypes(args)
      },
    }),

    defineTool({
      name: 'dataworks_list_folders',
      description:
        '浏览 DataWorks 数据开发（DataStudio）业务流程目录结构，列出指定父路径下的子文件夹。',
      parameters: {
        projectId: {
          type: 'integer',
          description: 'DataWorks 空间数字 ID',
        },
        projectIdentifier: {
          type: 'string',
          description: 'DataWorks 空间英文名称',
        },
        parentFolderPath: {
          type: 'string',
          description:
            '父目录路径（例如 "业务流程/订单数仓/MaxCompute/数据开发" 或空字符串 "" 查根目录）',
        },
        pageNumber: {
          type: 'integer',
          description: '页码，默认 1',
        },
        pageSize: {
          type: 'integer',
          description: '每页数量，默认 50，最大 100',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.listFolders(args)
      },
    }),

    defineTool({
      name: 'dataworks_list_files',
      description:
        '按关键字、目录路径、节点类型或调度 nodeId 搜索 DataStudio 数据开发文件/节点列表，返回 fileId、nodeId、fileName、fileType、owner、commitStatus 等。',
      parameters: {
        projectId: {
          type: 'integer',
          description: 'DataWorks 空间数字 ID',
        },
        projectIdentifier: {
          type: 'string',
          description: 'DataWorks 空间英文名称',
        },
        keyword: {
          type: 'string',
          description: '文件名模糊匹配关键字',
        },
        exactFileName: {
          type: 'string',
          description: '文件名精确匹配',
        },
        fileFolderPath: {
          type: 'string',
          description: '目录路径过滤',
        },
        fileTypes: {
          type: 'string',
          description: '节点类型编码列表，多个用英文逗号分隔（如 "10,6,221"，10=ODPS SQL，6=Shell，221=PyODPS2）',
        },
        nodeId: {
          type: 'integer',
          description: '按调度系统中的 NodeId 反查对应的开发文件',
        },
        useType: {
          type: 'string',
          enum: ['NORMAL', 'MANUAL', 'MANUAL_BIZ', 'SKIP', 'ADHOCQUERY', 'COMPONENT'] as const,
          description: '功能模块类型：NORMAL（默认，周期数据开发）、MANUAL（手动任务）、MANUAL_BIZ（手动业务流程）、ADHOCQUERY（临时查询）',
        },
        needContent: {
          type: 'boolean',
          description: '是否直接在列表中返回代码正文，默认 false（建议定位到单个文件后再调 dataworks_get_file）',
        },
        pageNumber: {
          type: 'integer',
          description: '页码，默认 1',
        },
        pageSize: {
          type: 'integer',
          description: '每页数量，默认 30，最大 100',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.listFiles(args)
      },
    }),

    defineTool({
      name: 'dataworks_get_file',
      description:
        '读取单个 DataStudio 节点的完整详情，包含代码正文 (Content) 以及完整的调度配置（CronExpress、上游依赖 InputList、本节点输出 OutputList、调度参数 ParaValue、资源组等）。修改节点前必须先调用此工具。',
      parameters: {
        fileId: {
          type: 'integer',
          description: '开发文件 ID（与 nodeId 二选一）',
        },
        nodeId: {
          type: 'integer',
          description: '调度节点 ID（与 fileId 二选一）',
        },
        projectId: {
          type: 'integer',
          description: 'DataWorks 空间数字 ID',
        },
        projectIdentifier: {
          type: 'string',
          description: 'DataWorks 空间英文名称',
        },
      },
      output: JSON_OUTPUT,
      isConcurrencySafe: () => true,
      async execute(args) {
        return await client.getFile(args)
      },
    }),

    defineTool({
      name: 'dataworks_create_file',
      description:
        '在 DataWorks 数据开发（DataStudio）中创建新的开发节点文件（如 ODPS SQL、Shell、PyODPS、EMR Hive/Spark 等），支持同时配置调度周期与上下游依赖。返回新建的 fileId。',
      parameters: {
        fileName: {
          type: 'string',
          required: true,
          description: '新建节点文件名',
        },
        fileType: {
          type: 'integer',
          required: true,
          description:
            '节点类型数字代码（例如 10=ODPS SQL, 6=Shell, 221=PyODPS2, 1251=PyODPS3, 227=EMR Hive, 228=EMR Spark, 229=EMR Spark SQL, 257=EMR Shell, 99=虚拟节点；不确定请先调 dataworks_list_file_types）',
        },
        content: {
          type: 'string',
          description: '节点代码正文内容（SQL / Shell / Python 等）',
        },
        fileFolderPath: {
          type: 'string',
          description:
            '目标业务流程目录路径（例如 "业务流程/订单链路/MaxCompute/数据开发"）',
        },
        createFolderIfNotExists: {
          type: 'boolean',
          description: '若目录不存在是否自动创建，默认 true',
        },
        fileDescription: {
          type: 'string',
          description: '节点描述备注',
        },
        projectId: {
          type: 'integer',
          description: 'DataWorks 空间数字 ID',
        },
        projectIdentifier: {
          type: 'string',
          description: 'DataWorks 空间英文名称',
        },
        connectionName: {
          type: 'string',
          description: '绑定计算引擎数据源名称（如 odps_first）',
        },
        cronExpress: {
          type: 'string',
          description: '调度 Cron 表达式（例如每天凌晨 02:30 为 "00 30 02 * * ?"）',
        },
        cycleType: {
          type: 'string',
          enum: ['DAY', 'NOT_DAY'] as const,
          description: '调度周期类型：DAY（天/周/月任务）或 NOT_DAY（小时/分钟任务）',
        },
        schedulerType: {
          type: 'string',
          enum: ['NORMAL', 'MANUAL', 'PAUSE', 'SKIP'] as const,
          description: '调度方式：NORMAL（正常调度）、MANUAL（手动任务）、PAUSE（暂停调度）、SKIP（空跑调度）',
        },
        autoParsing: {
          type: 'boolean',
          description: '是否开启代码自动解析血缘依赖',
        },
        inputList: {
          type: 'string',
          description: '同周期父节点输出名称列表，多个用英文逗号分隔（如 "dw_prod_root"）',
        },
        outputList: {
          type: 'string',
          description: '本节点调度输出名称，多个用英文逗号分隔',
        },
        paraValue: {
          type: 'string',
          description: '调度参数，多个用空格分隔（如 "bizdate=$bizdate env=prod"）',
        },
        dependentType: {
          type: 'string',
          enum: ['NONE', 'SELF', 'CHILD', 'USER_DEFINE'] as const,
          description: '跨周期依赖策略',
        },
        dependentNodeIdList: {
          type: 'string',
          description: '当 dependentType=USER_DEFINE 时依赖的节点 ID 列表（逗号分隔）',
        },
        rerunMode: {
          type: 'string',
          enum: ['ALL_ALLOWED', 'FAILURE_ALLOWED', 'ALL_DENIED'] as const,
          description: '重跑属性：ALL_ALLOWED（运行成功或失败皆可重跑）、FAILURE_ALLOWED（仅失败可重跑）、ALL_DENIED（不可重跑）',
        },
        resourceGroupIdentifier: {
          type: 'string',
          description: '指定调度资源组标识（identifier）',
        },
      },
      output: JSON_OUTPUT,
      async execute(args) {
        return await client.createFile(args)
      },
    }),

    defineTool({
      name: 'dataworks_update_file',
      description:
        '更新 DataStudio 已有节点的代码正文或调度属性（仅修改传入的非空字段）。更新后文件处于开发态未提交状态，需提交上线时再调用 dataworks_submit_file 与 dataworks_deploy_file。',
      parameters: {
        fileId: {
          type: 'integer',
          required: true,
          description: '目标开发文件 ID',
        },
        content: {
          type: 'string',
          description: '更新后的完整节点代码正文',
        },
        fileName: {
          type: 'string',
          description: '重命名后的文件名（不改名请勿传入）',
        },
        fileFolderPath: {
          type: 'string',
          description: '移动后的目录路径（不移动请勿传入）',
        },
        fileDescription: {
          type: 'string',
          description: '更新节点描述',
        },
        projectId: {
          type: 'integer',
          description: 'DataWorks 空间数字 ID',
        },
        projectIdentifier: {
          type: 'string',
          description: 'DataWorks 空间英文名称',
        },
        connectionName: {
          type: 'string',
          description: '绑定计算数据源名称',
        },
        cronExpress: {
          type: 'string',
          description: '调度 Cron 表达式',
        },
        cycleType: {
          type: 'string',
          enum: ['DAY', 'NOT_DAY'] as const,
          description: '调度周期类型：DAY 或 NOT_DAY',
        },
        schedulerType: {
          type: 'string',
          enum: ['NORMAL', 'MANUAL', 'PAUSE', 'SKIP'] as const,
          description: '调度类型',
        },
        autoParsing: {
          type: 'boolean',
          description: '是否开启代码自动血缘解析',
        },
        inputList: {
          type: 'string',
          description: '父节点输出列表（逗号分隔）',
        },
        outputList: {
          type: 'string',
          description: '本节点输出列表（逗号分隔）',
        },
        paraValue: {
          type: 'string',
          description: '调度参数（如 "bizdate=$bizdate"）',
        },
        rerunMode: {
          type: 'string',
          enum: ['ALL_ALLOWED', 'FAILURE_ALLOWED', 'ALL_DENIED'] as const,
          description: '重跑模式',
        },
        resourceGroupIdentifier: {
          type: 'string',
          description: '调度资源组标识',
        },
        stop: {
          type: 'boolean',
          description: '是否暂停调度（true=暂停，false=恢复）',
        },
      },
      output: JSON_OUTPUT,
      async execute(args) {
        return await client.updateFile(args)
      },
    }),

    defineTool({
      name: 'dataworks_submit_file',
      description:
        '将 DataStudio 节点文件从开发草稿提交到调度开发环境（单环境简单模式空间提交后即生效；标准双环境模式空间提交后还需调用 dataworks_deploy_file 发布至生产环境）。返回异步部署/提交包 deploymentId。',
      parameters: {
        fileId: {
          type: 'integer',
          required: true,
          description: '要提交的开发文件 ID',
        },
        comment: {
          type: 'string',
          description: '本次提交版本备注说明',
        },
        skipAllDeployFileExtensions: {
          type: 'boolean',
          description: '是否跳过提交后的前置代码检查扩展点，默认 false',
        },
        projectId: {
          type: 'integer',
          description: 'DataWorks 空间数字 ID',
        },
        projectIdentifier: {
          type: 'string',
          description: 'DataWorks 空间英文名称',
        },
      },
      output: JSON_OUTPUT,
      async execute(args) {
        return await client.submitFile(args)
      },
    }),

    defineTool({
      name: 'dataworks_deploy_file',
      description:
        '【生产变更操作】在标准模式（开发/生产隔离）工作空间中，将已提交的节点文件正式发布到生产调度系统。执行前请确认代码与依赖无误。',
      parameters: {
        fileId: {
          type: 'integer',
          description: '要发布的开发文件 ID（与 nodeId 二选一）',
        },
        nodeId: {
          type: 'integer',
          description: '要发布的调度节点 ID（与 fileId 二选一）',
        },
        comment: {
          type: 'string',
          description: '本次生产发布说明',
        },
        projectId: {
          type: 'integer',
          description: 'DataWorks 空间数字 ID',
        },
        projectIdentifier: {
          type: 'string',
          description: 'DataWorks 空间英文名称',
        },
      },
      output: JSON_OUTPUT,
      async execute(args) {
        return await client.deployFile(args)
      },
    }),
  ]
}
