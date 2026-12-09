[简体中文](README.md) | [English](README.en.md)

# `dsh-plugin-dataworks`

面向 **DeepSeek Harness (`@deepseek-ai/dsh`)** 的阿里云**私有云 / 专有云（Apsara Stack）DataWorks (`2020-05-18`) 与独立实时计算 Flink（Ververica VVP / FOAS）** 原生 Cordis 插件。

> **为什么需要独立开发此插件？**
> 阿里云官方 `alibabacloud-dataworks-mcp-server` 强绑定公有云新版 SDK (`2024-05-18`) 与 `*.aliyuncs.com` 公网域名。本插件基于 **`@alicloud/dataworks-public20200518`** 与 **`@alicloud/ververica20220718` / FOAS `2018-11-11`** 构建，原生支持**私有云自定义内网 POP Endpoint、HTTP/自签名 HTTPS (`ignoreSSL`)、自定义根证书 (`ca`) 以及飞天专有云 ASCM 请求头 (`x-acs-organizationid` / `x-acs-resourcegroupid`)**，并自带适配 `2020-05-18` 的操作规范 `SKILL.md`。

---

## 一、功能模块与工具清单（共 22 个原生 Tools + 1 个内置 Skill）

### 1. 空间与元数据 / 血缘（7 个工具）
| 工具名称 | 对应 OpenAPI | 说明 |
| :--- | :--- | :--- |
| `dataworks_list_projects` | `ListProjects` | 分页查询 DataWorks 工作空间列表 |
| `dataworks_get_project` | `GetProject` | 查询工作空间环境模式、调度与引擎配置详情 |
| `dataworks_list_meta_db_tables` | `GetMetaDBTableList` | 列举 MaxCompute (ODPS) 或 EMR 库下的表及 `tableGuid` |
| `dataworks_get_meta_table_info` | `GetMetaTableBasicInfo` | 查询表负责人、注释、生命周期、物理存储大小等基础属性 |
| `dataworks_get_meta_table_columns` | `GetMetaTableColumn` | 查询表字段名、字段类型、主键/分区键标识与字段注释 |
| `dataworks_get_meta_table_partitions` | `GetMetaTablePartition` | 查询分区列表、记录数与最新产出时间 |
| `dataworks_get_meta_table_lineage` | `GetMetaTableLineage` | 查询上游 (`up`)、下游 (`down`) 或并发合并完整上下游 (`both`) 表级血缘 |

### 2. 数据开发 DataStudio（8 个工具）
| 工具名称 | 对应 OpenAPI | 说明 |
| :--- | :--- | :--- |
| `dataworks_list_file_types` | `ListFileType` | 查询当前私有云画布支持的全部节点类型编码（如 ODPS SQL `10`、Shell `6`、EMR、扩展节点等） |
| `dataworks_list_folders` | `ListFolders` | 浏览 DataStudio 业务流程目录树 |
| `dataworks_list_files` | `ListFiles` | 按关键字、目录、节点类型或 `nodeId` 搜索节点文件 |
| `dataworks_get_file` | `GetFile` | 读取节点完整代码正文 (`Content`) 与调度依赖 (`CronExpress` / `InputList` / `OutputList`) |
| `dataworks_create_file` | `CreateFile` | 新建离线调度或脚本开发节点文件 |
| `dataworks_update_file` | `UpdateFile` | 更新已有节点代码正文或调度配置 |
| `dataworks_submit_file` | `SubmitFile` | 提交开发态节点至调度系统 |
| `dataworks_deploy_file` | `DeployFile` | 将已提交节点正式发布至生产环境（标准双环境空间） |

### 3. 独立实时计算 Flink（7 个工具，支持 VVP `2022-07-18` 与 FOAS `2018-11-11` 双引擎）
| 工具名称 | Ververica (VVP) / FOAS 映射 | 说明 |
| :--- | :--- | :--- |
| `flink_list_jobs` | `ListDeployments` / `ListJob` (`ListProject`) | 查询实时计算流/批作业列表 |
| `flink_get_job` | `GetDeployment` + `ListJobs` / `GetJob` | 查看流作业 SQL/JAR 配置、并发参数与关联运行实例 |
| `flink_validate_sql` | `ValidateSqlStatement`（VVP） | 在线预校验 Flink SQL DDL/DML 语法与连接器元数据 |
| `flink_create_job` | `CreateDeployment` / `CreateJob` | 新建 Flink SQL 或 Flink JAR 部署作业 |
| `flink_update_job` | `UpdateDeployment` / `UpdateJob` | 更新流作业 SQL 脚本、JAR 参数或 `flinkConf` |
| `flink_start_job` | `StartJob` | 启动作业（支持 `LATEST_STATE`、`NONE`、`LATEST_SAVEPOINT`、`FROM_SAVEPOINT`） |
| `flink_stop_job` | `StopJob` | 停止运行实例（VVP 默认使用 `STOP_WITH_SAVEPOINT` 安全打快照停止） |

### 4. 内置 Skill
- **`dataworks-private-cloud`**（位于 `skills/dataworks-private-cloud/SKILL.md`）：插件加载时自动注入 `ctx.skills`，指导 Agent 遵循 `2020-05-18` 接口规范、先读后改防丢依赖、生产发布与流作业停机前安全确认，以及私有云 SSL/ASCM 排障 SOP。

---

## 二、构建与挂载到 DeepSeek Harness (`dsh`)

### 1. 本地编译与测试
```bash
npm install
npm run build
npm test
```

### 2. 安装到 `dsh` Profile

方式一：通过 `dsh` CLI 直接添加本地插件包：
```bash
npx @deepseek-ai/dsh plugin --profile web add /path/to/dsh-plugin-dataworks
```

方式二：在 `~/.dsh/profiles/web/cordis.patch.yml` 中手动插入并配置私有云参数：

```yaml
- insert:
    - id: dataworks
      name: /path/to/dsh-plugin-dataworks
      config:
        # 密钥建议通过环境变量注入，也可在此直接填写
        accessKeyId: !!js process.env.DATAWORKS_ACCESS_KEY_ID
        accessKeySecret: !!js process.env.DATAWORKS_ACCESS_KEY_SECRET
        regionId: cn-shanghai
        # 私有云 DataWorks 2020-05-18 POP 内网域名或网关地址（支持带 http:// 或 https:// 前缀）
        endpoint: https://dataworks.your-apsara-domain.internal
        # 私有云自签名证书环境建议开启
        ignoreSSL: true
        # 飞天专有云 ASCM 网关可选组织与资源集上下文（自动注入 x-acs-organizationid / x-acs-resourcegroupid）
        organizationId: "1"
        resourceGroupId: "10"
        # 默认 DataWorks 空间（调用工具时免重复传参）
        defaultProjectIdentifier: dw_prod
        # 模块按需开关
        enabledModules:
          metadata: true
          datastudio: true
          flink: true
        # 独立实时计算 Flink 配置
        flink:
          # 可选 ververica (VVP 2022-07-18) 或 foas (早期飞天 2018-11-11)
          engine: ververica
          endpoint: https://ververica.your-apsara-domain.internal
          defaultWorkspace: your-vvp-workspace-id
          defaultNamespace: default-namespace
          # 若 engine 为 foas，可根据专有云 POP 网关形态选 ROA（默认）或 RPC
          foasStyle: ROA
```

随后启动 DeepSeek Harness：
```bash
export DATAWORKS_ACCESS_KEY_ID="你的私有云_AK"
export DATAWORKS_ACCESS_KEY_SECRET="你的私有云_SK"
npx @deepseek-ai/dsh web
```

---

## 三、支持的环境变量速查

即使不在 `cordis.patch.yml` 中写明 `config`，插件也会自动回退读取以下环境变量：

| 环境变量 | 说明 |
| :--- | :--- |
| `DATAWORKS_ACCESS_KEY_ID` / `ALIBABA_CLOUD_ACCESS_KEY_ID` | 访问密钥 AK |
| `DATAWORKS_ACCESS_KEY_SECRET` / `ALIBABA_CLOUD_ACCESS_KEY_SECRET` | 访问密钥 SK |
| `DATAWORKS_REGION_ID` / `ALIBABA_CLOUD_REGION_ID` | 地域 ID（默认 `cn-shanghai`） |
| `DATAWORKS_ENDPOINT` | 私有云 DataWorks POP 内网域名或 URL |
| `DATAWORKS_PROTOCOL` | `HTTPS`（默认）或 `HTTP` |
| `DATAWORKS_IGNORE_SSL` | `true` / `false`，是否跳过自签名 SSL 校验 |
| `APSARA_ORGANIZATION_ID` | 飞天专有云组织 ID（映射 `x-acs-organizationid`） |
| `APSARA_RESOURCE_GROUP_ID` | 飞天专有云资源集 ID（映射 `x-acs-resourcegroupid`） |
| `DATAWORKS_PROJECT_ID` / `DATAWORKS_PROJECT_IDENTIFIER` | 默认 DataWorks 工作空间 ID 或英文名 |
| `FLINK_ENGINE` | `ververica`（默认）或 `foas` |
| `FLINK_ENDPOINT` | 私有云 Flink OpenAPI 内网域名或 URL |
| `FLINK_WORKSPACE` | Ververica 默认 Workspace ID |
| `FLINK_NAMESPACE` | Ververica 默认 Namespace 或 FOAS 默认 ProjectName |
| `FLINK_FOAS_STYLE` | FOAS 协议风格：`ROA`（默认）或 `RPC` |

---

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
