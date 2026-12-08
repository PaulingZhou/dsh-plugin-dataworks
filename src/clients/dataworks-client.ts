import DataWorksPkg, * as $DataWorks from '@alicloud/dataworks-public20200518'
import type { JsonValue } from '@deepseek-ai/dsh-tools'
import { resolveDataWorksConfig, type Config, type ResolvedDataWorksConfig } from '../config.js'
import {
  createPopOpenApiConfig,
  createPopRuntimeOptions,
  formatPopError,
  toLosslessJson,
} from './pop-helper.js'

type DataWorksClientClass = typeof DataWorksPkg.default
type DataWorksSdkClient = InstanceType<DataWorksClientClass>

function unwrapCjsDefault<T>(mod: unknown): T {
  if (typeof mod === 'function') return mod as T
  const candidate = (mod as { default?: T })?.default
  return (candidate ?? mod) as T
}

const DataWorksClientCtor = unwrapCjsDefault<DataWorksClientClass>(DataWorksPkg)

export interface ProjectSelector {
  projectId?: number
  projectIdentifier?: string
}

export interface ListProjectsParams {
  pageNumber?: number
  pageSize?: number
  resourceManagerResourceGroupId?: string
}

export interface ListMetaDbTablesParams {
  dataSourceType?: 'odps' | 'emr'
  appGuid?: string
  projectName?: string
  clusterId?: string
  databaseName?: string
  pageNumber?: number
  pageSize?: number
}

export interface MetaTableSelector {
  tableGuid?: string
  dataSourceType?: 'odps' | 'emr'
  clusterId?: string
  databaseName?: string
  tableName?: string
}

export interface GetMetaTableColumnsParams extends MetaTableSelector {
  pageNum?: number
  pageSize?: number
}

export interface GetMetaTablePartitionsParams extends MetaTableSelector {
  pageNumber?: number
  pageSize?: number
  sortField?: 'name' | 'modify_time'
  sortOrder?: 'asc' | 'desc'
}

export interface GetMetaTableLineageParams extends MetaTableSelector {
  direction?: 'up' | 'down' | 'both'
  pageSize?: number
  nextPrimaryKey?: string
}

export interface ListFileTypesParams extends ProjectSelector {
  keyword?: string
  locale?: 'zh-CN' | 'en-US'
  pageNumber?: number
  pageSize?: number
}

export interface ListFoldersParams extends ProjectSelector {
  parentFolderPath?: string
  pageNumber?: number
  pageSize?: number
}

export interface ListFilesParams extends ProjectSelector {
  keyword?: string
  exactFileName?: string
  fileFolderPath?: string
  fileTypes?: string
  fileIdIn?: string
  nodeId?: number
  owner?: string
  useType?: 'NORMAL' | 'MANUAL' | 'MANUAL_BIZ' | 'SKIP' | 'ADHOCQUERY' | 'COMPONENT'
  needContent?: boolean
  needAbsoluteFolderPath?: boolean
  pageNumber?: number
  pageSize?: number
}

export interface GetFileParams extends ProjectSelector {
  fileId?: number
  nodeId?: number
}

export interface CreateFileParams extends ProjectSelector {
  fileName: string
  fileType: number
  content?: string
  fileFolderPath?: string
  createFolderIfNotExists?: boolean
  fileDescription?: string
  connectionName?: string
  owner?: string
  cronExpress?: string
  cycleType?: 'DAY' | 'NOT_DAY'
  schedulerType?: 'NORMAL' | 'MANUAL' | 'PAUSE' | 'SKIP'
  autoParsing?: boolean
  inputList?: string
  outputList?: string
  paraValue?: string
  dependentType?: 'NONE' | 'SELF' | 'CHILD' | 'USER_DEFINE'
  dependentNodeIdList?: string
  rerunMode?: 'ALL_ALLOWED' | 'FAILURE_ALLOWED' | 'ALL_DENIED'
  autoRerunTimes?: number
  autoRerunIntervalMillis?: number
  resourceGroupIdentifier?: string
  advancedSettings?: string
}

export interface UpdateFileParams extends ProjectSelector {
  fileId: number
  fileName?: string
  content?: string
  fileFolderPath?: string
  fileDescription?: string
  connectionName?: string
  owner?: string
  cronExpress?: string
  cycleType?: 'DAY' | 'NOT_DAY'
  schedulerType?: 'NORMAL' | 'MANUAL' | 'PAUSE' | 'SKIP'
  autoParsing?: boolean
  inputList?: string
  outputList?: string
  paraValue?: string
  dependentType?: 'NONE' | 'SELF' | 'CHILD' | 'USER_DEFINE'
  dependentNodeIdList?: string
  rerunMode?: 'ALL_ALLOWED' | 'FAILURE_ALLOWED' | 'ALL_DENIED'
  autoRerunTimes?: number
  autoRerunIntervalMillis?: number
  resourceGroupIdentifier?: string
  advancedSettings?: string
  stop?: boolean
}

export interface SubmitFileParams extends ProjectSelector {
  fileId: number
  comment?: string
  skipAllDeployFileExtensions?: boolean
}

export interface DeployFileParams extends ProjectSelector {
  fileId?: number
  nodeId?: number
  comment?: string
}

export class PrivateDataWorksClient {
  private sdkClient?: DataWorksSdkClient

  constructor(
    private readonly rawConfig: Config,
    private readonly injectedSdk?: DataWorksSdkClient,
  ) {}

  private getResolved(): ResolvedDataWorksConfig {
    return resolveDataWorksConfig(this.rawConfig)
  }

  private getSdk(resolved: ResolvedDataWorksConfig): DataWorksSdkClient {
    if (this.injectedSdk) return this.injectedSdk
    if (!this.sdkClient) {
      this.sdkClient = new DataWorksClientCtor(createPopOpenApiConfig(resolved))
    }
    return this.sdkClient
  }

  private resolveWorkspace(
    input: ProjectSelector,
    resolved: ResolvedDataWorksConfig,
  ): { projectId?: number; projectIdentifier?: string } {
    const projectId = input.projectId ?? resolved.defaultProjectId
    const projectIdentifier = input.projectIdentifier?.trim() || resolved.defaultProjectIdentifier
    if (projectId === undefined && !projectIdentifier) {
      throw new Error(
        '缺少工作空间标识：请传入 `projectId` 或 `projectIdentifier`（也可在插件配置中设置 `defaultProjectId` / `defaultProjectIdentifier`）。',
      )
    }
    return { projectId, projectIdentifier }
  }

  async listProjects(params: ListProjectsParams = {}): Promise<JsonValue> {
    const resolved = this.getResolved()
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.ListProjectsRequest({
        pageNumber: params.pageNumber ?? 1,
        pageSize: params.pageSize ?? 20,
        resourceManagerResourceGroupId: params.resourceManagerResourceGroupId,
      })
      const resp = await this.getSdk(resolved).listProjectsWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.ListProjects')
    }
  }

  async getProject(params: ProjectSelector = {}): Promise<JsonValue> {
    const resolved = this.getResolved()
    const ws = this.resolveWorkspace(params, resolved)
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.GetProjectRequest(ws)
      const resp = await this.getSdk(resolved).getProjectWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.GetProject')
    }
  }

  async listMetaDbTables(params: ListMetaDbTablesParams = {}): Promise<JsonValue> {
    const resolved = this.getResolved()
    const runtime = createPopRuntimeOptions(resolved)
    const dataSourceType = params.dataSourceType ?? 'odps'
    let appGuid = params.appGuid?.trim()
    if (!appGuid && dataSourceType === 'odps') {
      const proj = params.projectName?.trim() || resolved.defaultProjectIdentifier
      if (proj) {
        appGuid = proj.startsWith('odps.') ? proj : `odps.${proj}`
      }
    }
    try {
      const req = new $DataWorks.GetMetaDBTableListRequest({
        dataSourceType,
        appGuid,
        clusterId: params.clusterId,
        databaseName: params.databaseName,
        pageNumber: params.pageNumber ?? 1,
        pageSize: params.pageSize ?? 50,
      })
      const resp = await this.getSdk(resolved).getMetaDBTableListWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.GetMetaDBTableList')
    }
  }

  async getMetaTableBasicInfo(
    params: MetaTableSelector & { extension?: boolean },
  ): Promise<JsonValue> {
    const resolved = this.getResolved()
    const runtime = createPopRuntimeOptions(resolved)
    if (!params.tableGuid && !params.tableName) {
      throw new Error(
        '请提供 `tableGuid`（如 `odps.my_project.my_table`）或 EMR 表的 `clusterId` + `databaseName` + `tableName`。',
      )
    }
    try {
      const req = new $DataWorks.GetMetaTableBasicInfoRequest({
        tableGuid: params.tableGuid,
        dataSourceType: params.dataSourceType ?? (params.clusterId ? 'emr' : 'odps'),
        clusterId: params.clusterId,
        databaseName: params.databaseName,
        tableName: params.tableName,
        extension: params.extension ?? true,
      })
      const resp = await this.getSdk(resolved).getMetaTableBasicInfoWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.GetMetaTableBasicInfo')
    }
  }

  async getMetaTableColumns(params: GetMetaTableColumnsParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    const runtime = createPopRuntimeOptions(resolved)
    if (!params.tableGuid && !params.tableName) {
      throw new Error('请提供 `tableGuid`（如 `odps.my_project.my_table`）或 EMR 表参数。')
    }
    try {
      const req = new $DataWorks.GetMetaTableColumnRequest({
        tableGuid: params.tableGuid,
        dataSourceType: params.dataSourceType,
        clusterId: params.clusterId,
        databaseName: params.databaseName,
        tableName: params.tableName,
        pageNum: params.pageNum ?? 1,
        pageSize: params.pageSize ?? 100,
      })
      const resp = await this.getSdk(resolved).getMetaTableColumnWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.GetMetaTableColumn')
    }
  }

  async getMetaTablePartitions(params: GetMetaTablePartitionsParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    const runtime = createPopRuntimeOptions(resolved)
    if (!params.tableGuid && !params.tableName) {
      throw new Error('请提供 `tableGuid`（如 `odps.my_project.my_table`）或 EMR 表参数。')
    }
    try {
      const sortCriterion =
        params.sortField || params.sortOrder
          ? new $DataWorks.GetMetaTablePartitionRequestSortCriterion({
              sortField: params.sortField ?? 'name',
              order: params.sortOrder ?? 'desc',
            })
          : undefined
      const req = new $DataWorks.GetMetaTablePartitionRequest({
        tableGuid: params.tableGuid,
        dataSourceType: params.dataSourceType,
        clusterId: params.clusterId,
        databaseName: params.databaseName,
        tableName: params.tableName,
        pageNumber: params.pageNumber ?? 1,
        pageSize: params.pageSize ?? 50,
        sortCriterion,
      })
      const resp = await this.getSdk(resolved).getMetaTablePartitionWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.GetMetaTablePartition')
    }
  }

  async getMetaTableLineage(params: GetMetaTableLineageParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    const runtime = createPopRuntimeOptions(resolved)
    if (!params.tableGuid && !params.tableName) {
      throw new Error('请提供 `tableGuid`（如 `odps.my_project.my_table`）或 EMR 表参数。')
    }
    const sdk = this.getSdk(resolved)
    const direction = params.direction ?? 'both'

    const fetchSingleDirection = async (dir: 'up' | 'down'): Promise<JsonValue> => {
      const req = new $DataWorks.GetMetaTableLineageRequest({
        tableGuid: params.tableGuid,
        dataSourceType: params.dataSourceType,
        clusterId: params.clusterId,
        databaseName: params.databaseName,
        tableName: params.tableName,
        direction: dir,
        pageSize: params.pageSize ?? 50,
        nextPrimaryKey: params.nextPrimaryKey,
      })
      const resp = await sdk.getMetaTableLineageWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    }

    try {
      if (direction === 'both') {
        const [upstream, downstream] = await Promise.all([
          fetchSingleDirection('up'),
          fetchSingleDirection('down'),
        ])
        return {
          tableGuid: params.tableGuid ?? null,
          upstream,
          downstream,
        }
      }
      return await fetchSingleDirection(direction)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.GetMetaTableLineage')
    }
  }

  async listFileTypes(params: ListFileTypesParams = {}): Promise<JsonValue> {
    const resolved = this.getResolved()
    const ws = this.resolveWorkspace(params, resolved)
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.ListFileTypeRequest({
        ...ws,
        keyword: params.keyword,
        locale: params.locale ?? 'zh-CN',
        pageNumber: params.pageNumber ?? 1,
        pageSize: params.pageSize ?? 100,
      })
      const resp = await this.getSdk(resolved).listFileTypeWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.ListFileType')
    }
  }

  async listFolders(params: ListFoldersParams = {}): Promise<JsonValue> {
    const resolved = this.getResolved()
    const ws = this.resolveWorkspace(params, resolved)
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.ListFoldersRequest({
        ...ws,
        parentFolderPath: params.parentFolderPath ?? '',
        pageNumber: params.pageNumber ?? 1,
        pageSize: params.pageSize ?? 50,
      })
      const resp = await this.getSdk(resolved).listFoldersWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.ListFolders')
    }
  }

  async listFiles(params: ListFilesParams = {}): Promise<JsonValue> {
    const resolved = this.getResolved()
    const ws = this.resolveWorkspace(params, resolved)
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.ListFilesRequest({
        ...ws,
        keyword: params.keyword,
        exactFileName: params.exactFileName,
        fileFolderPath: params.fileFolderPath,
        fileTypes: params.fileTypes,
        fileIdIn: params.fileIdIn,
        nodeId: params.nodeId,
        owner: params.owner,
        useType: params.useType ?? 'NORMAL',
        needContent: params.needContent ?? false,
        needAbsoluteFolderPath: params.needAbsoluteFolderPath ?? true,
        pageNumber: params.pageNumber ?? 1,
        pageSize: params.pageSize ?? 30,
      })
      const resp = await this.getSdk(resolved).listFilesWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.ListFiles')
    }
  }

  async getFile(params: GetFileParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    const ws = this.resolveWorkspace(params, resolved)
    if (params.fileId === undefined && params.nodeId === undefined) {
      throw new Error('调用 `GetFile` 必须提供 `fileId` 或 `nodeId` 之一。')
    }
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.GetFileRequest({
        ...ws,
        fileId: params.fileId,
        nodeId: params.nodeId,
      })
      const resp = await this.getSdk(resolved).getFileWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.GetFile')
    }
  }

  async createFile(params: CreateFileParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    const ws = this.resolveWorkspace(params, resolved)
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.CreateFileRequest({
        ...ws,
        fileName: params.fileName,
        fileType: params.fileType,
        content: params.content,
        fileFolderPath: params.fileFolderPath,
        createFolderIfNotExists: params.createFolderIfNotExists ?? true,
        fileDescription: params.fileDescription,
        connectionName: params.connectionName,
        owner: params.owner,
        cronExpress: params.cronExpress,
        cycleType: params.cycleType,
        schedulerType: params.schedulerType,
        autoParsing: params.autoParsing,
        inputList: params.inputList,
        outputList: params.outputList,
        paraValue: params.paraValue,
        dependentType: params.dependentType,
        dependentNodeIdList: params.dependentNodeIdList,
        rerunMode: params.rerunMode,
        autoRerunTimes: params.autoRerunTimes,
        autoRerunIntervalMillis: params.autoRerunIntervalMillis,
        resourceGroupIdentifier: params.resourceGroupIdentifier,
        advancedSettings: params.advancedSettings,
      })
      const resp = await this.getSdk(resolved).createFileWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.CreateFile')
    }
  }

  async updateFile(params: UpdateFileParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    const ws = this.resolveWorkspace(params, resolved)
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.UpdateFileRequest({
        ...ws,
        fileId: params.fileId,
        fileName: params.fileName,
        content: params.content,
        fileFolderPath: params.fileFolderPath,
        fileDescription: params.fileDescription,
        connectionName: params.connectionName,
        owner: params.owner,
        cronExpress: params.cronExpress,
        cycleType: params.cycleType,
        schedulerType: params.schedulerType,
        autoParsing: params.autoParsing,
        inputList: params.inputList,
        outputList: params.outputList,
        paraValue: params.paraValue,
        dependentType: params.dependentType,
        dependentNodeIdList: params.dependentNodeIdList,
        rerunMode: params.rerunMode,
        autoRerunTimes: params.autoRerunTimes,
        autoRerunIntervalMillis: params.autoRerunIntervalMillis,
        resourceGroupIdentifier: params.resourceGroupIdentifier,
        advancedSettings: params.advancedSettings,
        stop: params.stop,
      })
      const resp = await this.getSdk(resolved).updateFileWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.UpdateFile')
    }
  }

  async submitFile(params: SubmitFileParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    const ws = this.resolveWorkspace(params, resolved)
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.SubmitFileRequest({
        ...ws,
        fileId: params.fileId,
        comment: params.comment,
        skipAllDeployFileExtensions: params.skipAllDeployFileExtensions,
      })
      const resp = await this.getSdk(resolved).submitFileWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.SubmitFile')
    }
  }

  async deployFile(params: DeployFileParams): Promise<JsonValue> {
    const resolved = this.getResolved()
    const ws = this.resolveWorkspace(params, resolved)
    if (params.fileId === undefined && params.nodeId === undefined) {
      throw new Error('调用 `DeployFile` 必须提供 `fileId` 或 `nodeId` 之一。')
    }
    const runtime = createPopRuntimeOptions(resolved)
    try {
      const req = new $DataWorks.DeployFileRequest({
        ...ws,
        fileId: params.fileId,
        nodeId: params.nodeId,
        comment: params.comment,
      })
      const resp = await this.getSdk(resolved).deployFileWithOptions(req, runtime)
      return toLosslessJson(resp.body)
    } catch (err) {
      throw formatPopError(err, 'DataWorks.DeployFile')
    }
  }
}
