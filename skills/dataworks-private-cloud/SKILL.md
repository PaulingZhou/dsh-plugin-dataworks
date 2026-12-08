---
name: dataworks-private-cloud
description: 阿里云私有云/专有云 DataWorks (OpenAPI 2020-05-18) 空间元数据、血缘、DataStudio 节点研发与实时计算 Flink (Ververica VVP / FOAS) 标准操作规范。当用户查询 DataWorks 项目空间、表结构与血缘、读写或发布数据开发节点代码、或管理 Flink 实时计算流作业时使用。
---

# 私有云 DataWorks (`2020-05-18`) & 实时计算 Flink 操作规范

本插件面向阿里云**私有云 / 飞天专有云（Apsara Stack）**（同时向下兼容公有云 `2020-05-18` 存量空间），提供 **DataWorks OpenAPI `2020-05-18`** 与**独立实时计算 Flink（Ververica VVP `2022-07-18` / FOAS `2018-11-11`）**标准工具集。

---

## 一、核心架构与边界认知

1. **禁止混淆 API 版本**：
   - 当前环境为 DataWorks **`2020-05-18`** 体系（节点以 `File` 模型管理，即 `ListFiles` / `GetFile` / `CreateFile` / `UpdateFile` / `SubmitFile` / `DeployFile`），**不是**公有云新版 `2024-05-18` FlowSpec 体系。
2. **离线调度 vs 实时计算 Flink 的职责分工**：
   - **DataWorks DataStudio (`dataworks_file_*`)**：负责离线周期调度节点（MaxCompute/ODPS SQL、PyODPS、Shell、EMR Hive/Spark/Shell 等）以及挂载在 DataStudio 画布中的扩展引擎节点。不确定当前私有云画布支持哪些节点类型时，**先调用 `dataworks_list_file_types`** 获取真实 `NodeTypeId`（即 `fileType`）。
   - **独立实时计算 Flink (`flink_*`)**：常驻流式 Flink SQL / JAR 作业由独立实时计算平台托管。插件按配置自动路由至 **Ververica VVP (`2022-07-18`)** 或 **FOAS (`2018-11-11`)** 接口。

---

## 二、标准作业 SOP（推荐调用顺序）

### 场景 1：空间探索、表结构与上下游血缘排查
1. **定位项目空间**：若未知 `projectId` 或 `projectIdentifier`（英文空间名），先调用 `dataworks_list_projects` 或 `dataworks_get_project`。
2. **构造标准 `tableGuid`**：
   - MaxCompute (ODPS) 表格式固定为：`odps.<projectIdentifier>.<tableName>`（例如 `odps.dw_prod.dwd_order_di`）。
   - EMR Hive / Hologres 等外部引擎表可通过 `dataworks_list_meta_db_tables` 先列出准确 `tableGuid`。
3. **查询表元数据与血缘**：
   - 基础属性（生命周期、负责人、存储量、注释）：`dataworks_get_meta_table_info`
   - 字段名、类型、主键与注释：`dataworks_get_meta_table_columns`
   - 分区列表（校验最新分区是否产出）：`dataworks_get_meta_table_partitions`
   - 上下游血缘追踪：`dataworks_get_meta_table_lineage`（`direction` 传 `up` 查上游来源表，传 `down` 查下游依赖表）。

### 场景 2：DataStudio 节点代码开发、修改与发布
1. **确认目录与节点类型**：
   - 查找已有节点：`dataworks_list_files`（支持按 `keyword`、`fileFolderPath`、`fileTypes` 过滤）或 `dataworks_list_folders` 浏览业务流程目录。
   - 新建节点前确认 `fileType`：常见标准编码为 `10` (ODPS SQL)、`6` (Shell)、`221` (PyODPS 2)、`1251` (PyODPS 3)、`227` (EMR Hive)、`228` (EMR Spark)、`229` (EMR Spark SQL)、`257` (EMR Shell)、`99` (虚拟节点)。若涉及私有云定制节点或 Flink 画布节点，务必先调 `dataworks_list_file_types`。
2. **读取完整节点配置与代码**：
   - 修改已有节点前，**必须先调用 `dataworks_get_file`** 读取最新 `content`（代码正文）、调度周期（`cronExpress`）、输入输出依赖（`inputList` / `outputList`）与连接数据源，防止覆盖关键调度依赖。
3. **创建或更新节点**：
   - 新建：`dataworks_create_file`（传入 `projectId` / `projectIdentifier`、`fileName`、`fileType`、`content`、`fileFolderPath`）。
   - 修改：`dataworks_update_file`（仅传入需变更字段，务必确认 `fileId` 准确）。
4. **提交与发布（变更高危操作）**：
   - `dataworks_submit_file`：将开发态代码提交至调度系统（生成变更包）。
   - **安全红线**：调用 `dataworks_deploy_file` 将节点发布至**生产环境**（标准模式双环境空间）前，除非用户在指令中已明确要求“直接发布上线”，否则应先展示代码变更摘要并向用户确认。

### 场景 3：独立实时计算 Flink 流作业管理
1. **查看作业列表与运行态**：
   - 调用 `flink_list_jobs` 查看指定空间/命名空间下的流作业（VVP Deployment 或 FOAS Job）。
   - 调用 `flink_get_job` 查看 SQL/JAR 配置、并发度、资源配置及当前状态。
2. **新建或更新流作业**：
   - 调用 `flink_create_job` 或 `flink_update_job` 提交 Flink SQL / 作业配置。
3. **启停流作业（高危操作）**：
   - 启动作业：`flink_start_job`（注意无状态启动与从最新快照/Savepoint 恢复的区别）。
   - 停止作业：`flink_stop_job`（生产流作业默认优先开启 `drain/savepoint` 保存状态快照，停止前确认是否影响下游实时链路）。

---

## 三、私有云常见故障自检提示

- **`InvalidEndpoint` / `ENOTFOUND` / 连接超时**：检查插件配置中的 `endpoint`（DataWorks 内网 POP 域名或网关 VIP）及当前运行环境是否已接入专有云内网/VPN。
- **`UNABLE_TO_VERIFY_LEAF_SIGNATURE` / 自签名证书错误**：私有云内网网关常使用企业自签 CA，可在插件配置中设置 `ignoreSSL: true` 或走内网 `protocol: "HTTP"`。
- **专有云 ASCM 组织鉴权拦截**：飞天专有云部分网关校验请求头中的组织与资源集上下文，请在插件配置中补充 `organizationId`（自动映射 `x-acs-organizationid`）和 `resourceGroupId`（自动映射 `x-acs-resourcegroupid`）或 `customHeaders`。
