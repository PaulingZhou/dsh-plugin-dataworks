[简体中文](README.md) | [English](README.en.md)

# `dsh-plugin-dataworks`

A native Cordis plugin for **DeepSeek Harness (`@deepseek-ai/dsh`)** that connects to Alibaba Cloud **private cloud / Apsara Stack DataWorks (`2020-05-18`)** and standalone **realtime compute Flink (Ververica VVP / FOAS)**.

> **Why a separate plugin?**
> The official Alibaba Cloud `alibabacloud-dataworks-mcp-server` is tied to the newer public-cloud SDK (`2024-05-18`) and public `*.aliyuncs.com` domains. This plugin is built on **`@alicloud/dataworks-public20200518`** and **`@alicloud/ververica20220718` / FOAS `2018-11-11`**. It natively supports a **custom intranet POP endpoint for private cloud, HTTP or self-signed HTTPS (`ignoreSSL`), a custom root certificate (`ca`), and Apsara Stack ASCM request headers (`x-acs-organizationid` / `x-acs-resourcegroupid`)**, and it ships an operation guide `SKILL.md` written for `2020-05-18`.

---

## 1. Modules and tools (22 native tools + 1 built-in skill)

### 1. Workspaces, metadata, and lineage (7 tools)
| Tool | OpenAPI | Description |
| :--- | :--- | :--- |
| `dataworks_list_projects` | `ListProjects` | Page through the list of DataWorks workspaces |
| `dataworks_get_project` | `GetProject` | Get workspace environment mode, scheduling, and engine configuration |
| `dataworks_list_meta_db_tables` | `GetMetaDBTableList` | List tables and `tableGuid` under a MaxCompute (ODPS) or EMR database |
| `dataworks_get_meta_table_info` | `GetMetaTableBasicInfo` | Get basic table attributes such as owner, comment, lifecycle, and physical storage size |
| `dataworks_get_meta_table_columns` | `GetMetaTableColumn` | Get column names, types, primary/partition key flags, and column comments |
| `dataworks_get_meta_table_partitions` | `GetMetaTablePartition` | List partitions, record counts, and the latest output time |
| `dataworks_get_meta_table_lineage` | `GetMetaTableLineage` | Get table-level lineage upstream (`up`), downstream (`down`), or both directions merged (`both`) |

### 2. DataStudio (8 tools)
| Tool | OpenAPI | Description |
| :--- | :--- | :--- |
| `dataworks_list_file_types` | `ListFileType` | List node-type codes supported by the current private-cloud canvas (for example ODPS SQL `10`, Shell `6`, EMR, and extension nodes) |
| `dataworks_list_folders` | `ListFolders` | Browse the DataStudio business-process folder tree |
| `dataworks_list_files` | `ListFiles` | Search node files by keyword, folder, node type, or `nodeId` |
| `dataworks_get_file` | `GetFile` | Read the full node code (`Content`) and scheduling dependencies (`CronExpress` / `InputList` / `OutputList`) |
| `dataworks_create_file` | `CreateFile` | Create an offline scheduling or script-development node file |
| `dataworks_update_file` | `UpdateFile` | Update an existing node's code or scheduling configuration |
| `dataworks_submit_file` | `SubmitFile` | Submit a development-state node to the scheduling system |
| `dataworks_deploy_file` | `DeployFile` | Deploy a submitted node to production (standard dual-environment workspace) |

### 3. Standalone realtime compute Flink (7 tools, VVP `2022-07-18` and FOAS `2018-11-11`)
| Tool | Ververica (VVP) / FOAS mapping | Description |
| :--- | :--- | :--- |
| `flink_list_jobs` | `ListDeployments` / `ListJob` (`ListProject`) | List realtime stream/batch jobs |
| `flink_get_job` | `GetDeployment` + `ListJobs` / `GetJob` | View a stream job's SQL/JAR configuration, parallelism, and related running instances |
| `flink_validate_sql` | `ValidateSqlStatement` (VVP) | Validate Flink SQL DDL/DML syntax and connector metadata online |
| `flink_create_job` | `CreateDeployment` / `CreateJob` | Create a Flink SQL or Flink JAR deployment |
| `flink_update_job` | `UpdateDeployment` / `UpdateJob` | Update a stream job's SQL script, JAR parameters, or `flinkConf` |
| `flink_start_job` | `StartJob` | Start a job (supports `LATEST_STATE`, `NONE`, `LATEST_SAVEPOINT`, `FROM_SAVEPOINT`) |
| `flink_stop_job` | `StopJob` | Stop a running instance (VVP defaults to `STOP_WITH_SAVEPOINT` to take a snapshot before stopping) |

### 4. Built-in skill
- **`dataworks-private-cloud`** (at `skills/dataworks-private-cloud/SKILL.md`): loaded into `ctx.skills` when the plugin starts. It tells the agent to follow the `2020-05-18` API conventions, read a node before changing it so dependencies are not lost, confirm before publishing to production or stopping a stream job, and follow the private-cloud SSL/ASCM troubleshooting steps.

---

## 2. Build and attach to DeepSeek Harness (`dsh`)

### 1. Build and test locally
```bash
npm install
npm run build
npm test
```

### 2. Install into a `dsh` profile

Option 1: add the local plugin package with the `dsh` CLI:
```bash
npx @deepseek-ai/dsh plugin --profile web add /path/to/dsh-plugin-dataworks
```

Option 2: insert it manually in `~/.dsh/profiles/web/cordis.patch.yml` and set the private-cloud parameters:

```yaml
- insert:
    - id: dataworks
      name: /path/to/dsh-plugin-dataworks
      config:
        # Prefer injecting keys through environment variables; you can also fill them in here
        accessKeyId: !!js process.env.DATAWORKS_ACCESS_KEY_ID
        accessKeySecret: !!js process.env.DATAWORKS_ACCESS_KEY_SECRET
        regionId: cn-shanghai
        # Private-cloud DataWorks 2020-05-18 POP intranet domain or gateway (http:// or https:// prefix is accepted)
        endpoint: https://dataworks.your-apsara-domain.internal
        # Recommended when the private cloud uses a self-signed certificate
        ignoreSSL: true
        # Optional Apsara Stack ASCM organization and resource-group context (injected as x-acs-organizationid / x-acs-resourcegroupid)
        organizationId: "1"
        resourceGroupId: "10"
        # Default DataWorks workspace, so tools do not need it repeated on every call
        defaultProjectIdentifier: dw_prod
        # Toggle modules as needed
        enabledModules:
          metadata: true
          datastudio: true
          flink: true
        # Standalone realtime compute Flink
        flink:
          # ververica (VVP 2022-07-18) or foas (earlier Apsara Stack 2018-11-11)
          engine: ververica
          endpoint: https://ververica.your-apsara-domain.internal
          defaultWorkspace: your-vvp-workspace-id
          defaultNamespace: default-namespace
          # If engine is foas, choose ROA (default) or RPC to match the Apsara Stack POP gateway
          foasStyle: ROA
```

Then start DeepSeek Harness:
```bash
export DATAWORKS_ACCESS_KEY_ID="your-private-cloud-AK"
export DATAWORKS_ACCESS_KEY_SECRET="your-private-cloud-SK"
npx @deepseek-ai/dsh web
```

---

## 3. Environment variables

Even if `config` is omitted in `cordis.patch.yml`, the plugin falls back to these environment variables:

| Environment variable | Description |
| :--- | :--- |
| `DATAWORKS_ACCESS_KEY_ID` / `ALIBABA_CLOUD_ACCESS_KEY_ID` | Access key ID (AK) |
| `DATAWORKS_ACCESS_KEY_SECRET` / `ALIBABA_CLOUD_ACCESS_KEY_SECRET` | Access key secret (SK) |
| `DATAWORKS_REGION_ID` / `ALIBABA_CLOUD_REGION_ID` | Region ID (default `cn-shanghai`) |
| `DATAWORKS_ENDPOINT` | Private-cloud DataWorks POP intranet domain or URL |
| `DATAWORKS_PROTOCOL` | `HTTPS` (default) or `HTTP` |
| `DATAWORKS_IGNORE_SSL` | `true` / `false`, whether to skip verification of a self-signed SSL certificate |
| `APSARA_ORGANIZATION_ID` | Apsara Stack organization ID (mapped to `x-acs-organizationid`) |
| `APSARA_RESOURCE_GROUP_ID` | Apsara Stack resource-group ID (mapped to `x-acs-resourcegroupid`) |
| `DATAWORKS_PROJECT_ID` / `DATAWORKS_PROJECT_IDENTIFIER` | Default DataWorks workspace ID or identifier |
| `FLINK_ENGINE` | `ververica` (default) or `foas` |
| `FLINK_ENDPOINT` | Private-cloud Flink OpenAPI intranet domain or URL |
| `FLINK_WORKSPACE` | Default Ververica workspace ID |
| `FLINK_NAMESPACE` | Default Ververica namespace, or default FOAS project name |
| `FLINK_FOAS_STYLE` | FOAS protocol style: `ROA` (default) or `RPC` |

---

## License

This project is released under the [MIT License](LICENSE).
