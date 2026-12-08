import { Context } from '@deepseek-ai/cordis'
import SkillService from '@deepseek-ai/dsh-skill'
import SystemPromptService from '@deepseek-ai/dsh-system-prompt'
import ToolRegistry from '@deepseek-ai/dsh-tools'
import type { CallId } from '@deepseek-ai/dsh-llm'
import { describe, expect, it, vi } from 'vitest'
import { PrivateDataWorksClient } from '../src/clients/dataworks-client.js'
import { PrivateFlinkClient } from '../src/clients/flink-client.js'
import {
  buildPrivateCloudHeaders,
  createPopRuntimeOptions,
  formatPopError,
} from '../src/clients/pop-helper.js'
import {
  normalizeEndpointAndProtocol,
  resolveDataWorksConfig,
  resolveFlinkConfig,
} from '../src/config.js'
import plugin, {
  BUNDLED_SKILL_NAME,
  registerDataWorksCapabilities,
} from '../src/index.js'

describe('Private Cloud Config & POP Helpers', () => {
  it('normalizes full URL endpoints and extracts HTTP/HTTPS protocol', () => {
    expect(normalizeEndpointAndProtocol('https://dataworks.apsara.local:8443/')).toEqual({
      endpoint: 'dataworks.apsara.local:8443',
      protocol: 'HTTPS',
    })
    expect(normalizeEndpointAndProtocol('http://10.10.20.5:8080/')).toEqual({
      endpoint: '10.10.20.5:8080',
      protocol: 'HTTP',
    })
    expect(normalizeEndpointAndProtocol('dataworks-vpc.apsara.internal', 'HTTP')).toEqual({
      endpoint: 'dataworks-vpc.apsara.internal',
      protocol: 'HTTP',
    })
  })

  it('injects Apsara Stack organizationId, resourceGroupId, customHeaders, and ignoreSSL', () => {
    const resolved = resolveDataWorksConfig(
      {
        accessKeyId: 'ak_test',
        accessKeySecret: 'sk_test',
        regionId: 'cn-private-1',
        endpoint: 'https://dw.private.cloud',
        ignoreSSL: true,
        organizationId: 'org-1001',
        resourceGroupId: 'rg-2002',
        customHeaders: { 'x-custom-gateway': 'apsara-pop' },
      },
      {},
    )

    const headers = buildPrivateCloudHeaders(resolved)
    expect(headers).toEqual({
      'x-acs-regionid': 'cn-private-1',
      'x-acs-organizationid': 'org-1001',
      'x-acs-resourcegroupid': 'rg-2002',
      'x-custom-gateway': 'apsara-pop',
    })

    const runtime = createPopRuntimeOptions(resolved)
    expect(runtime.ignoreSSL).toBe(true)
    expect(runtime.extendsParameters?.headers).toMatchObject(headers)
  })

  it('formats self-signed SSL certificate errors with private cloud hints', () => {
    const rawErr = Object.assign(new Error('UNABLE_TO_VERIFY_LEAF_SIGNATURE'), {
      code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    })
    const formatted = formatPopError(rawErr, 'DataWorks.ListProjects')
    expect(formatted.message).toContain('ignoreSSL: true')
  })
})

describe('PrivateDataWorksClient (2020-05-18)', () => {
  const baseConfig = {
    accessKeyId: 'ak_dw',
    accessKeySecret: 'sk_dw',
    endpoint: 'dataworks.apsara.local',
    ignoreSSL: true,
    organizationId: '123',
    defaultProjectIdentifier: 'dw_prod',
  }

  it('queries table lineage concurrently when direction=both and falls back to defaultProjectIdentifier', async () => {
    const mockSdk = {
      getProjectWithOptions: vi.fn().mockResolvedValue({
        body: { requestId: 'req-proj', data: { projectId: 10086, projectIdentifier: 'dw_prod' } },
      }),
      getMetaDBTableListWithOptions: vi.fn().mockResolvedValue({
        body: { data: { tableEntityList: [{ tableGuid: 'odps.dw_prod.dwd_order_di' }] } },
      }),
      getMetaTableColumnWithOptions: vi.fn().mockResolvedValue({
        body: { data: { columnList: [{ columnName: 'order_id', columnType: 'bigint' }] } },
      }),
      getMetaTableLineageWithOptions: vi
        .fn()
        .mockImplementation(async (req: { direction?: string }) => ({
          body: {
            data: {
              dataEntityList: [
                {
                  tableGuid:
                    req.direction === 'up'
                      ? 'odps.dw_prod.ods_order_raw'
                      : 'odps.dw_prod.ads_order_sum',
                },
              ],
            },
          },
        })),
      createFileWithOptions: vi.fn().mockResolvedValue({
        body: { data: 90001, requestId: 'req-create' },
      }),
      submitFileWithOptions: vi.fn().mockResolvedValue({
        body: { data: 70001, requestId: 'req-submit' },
      }),
    }

    const client = new PrivateDataWorksClient(baseConfig, mockSdk as never)

    const proj = await client.getProject({})
    expect(proj).toMatchObject({ data: { projectId: 10086 } })
    expect(mockSdk.getProjectWithOptions.mock.calls[0][0].projectIdentifier).toBe('dw_prod')
    expect(mockSdk.getProjectWithOptions.mock.calls[0][1].ignoreSSL).toBe(true)

    await client.listMetaDbTables({})
    expect(mockSdk.getMetaDBTableListWithOptions.mock.calls[0][0].appGuid).toBe('odps.dw_prod')

    await client.getMetaTableColumns({
      tableGuid: 'odps.dw_prod.dwd_order_di',
      pageNum: 2,
      pageSize: 50,
    })
    expect(mockSdk.getMetaTableColumnWithOptions.mock.calls[0][0].pageNum).toBe(2)

    const lineage = await client.getMetaTableLineage({
      tableGuid: 'odps.dw_prod.dwd_order_di',
      direction: 'both',
    })
    expect(lineage).toEqual({
      tableGuid: 'odps.dw_prod.dwd_order_di',
      upstream: { data: { dataEntityList: [{ tableGuid: 'odps.dw_prod.ods_order_raw' }] } },
      downstream: { data: { dataEntityList: [{ tableGuid: 'odps.dw_prod.ads_order_sum' }] } },
    })

    const created = await client.createFile({
      fileName: 'dwd_order_di.sql',
      fileType: 10,
      content: 'SELECT 1;',
      fileFolderPath: '业务流程/订单/MaxCompute/数据开发',
    })
    expect(created).toMatchObject({ data: 90001 })

    const submitted = await client.submitFile({
      fileId: 90001,
      comment: 'initial commit',
    })
    expect(submitted).toMatchObject({ data: 70001 })
  })
})

describe('PrivateFlinkClient (Ververica VVP & FOAS Dual Engine)', () => {
  it('handles Ververica VVP 2022-07-18 deployments, SQL validation, and start/stop lifecycle', async () => {
    const mockVvp = {
      listDeploymentsWithOptions: vi.fn().mockResolvedValue({
        body: { data: { deployments: [{ deploymentId: 'dep-1', name: 'realtime_order' }] } },
      }),
      getDeploymentWithOptions: vi.fn().mockResolvedValue({
        body: { data: { deploymentId: 'dep-1', name: 'realtime_order' } },
      }),
      listJobsWithOptions: vi.fn().mockResolvedValue({
        body: { data: { jobs: [{ jobId: 'job-inst-1', status: 'RUNNING' }] } },
      }),
      validateSqlStatementWithOptions: vi.fn().mockResolvedValue({
        body: { data: { validationResult: 'VALID' } },
      }),
      startJobWithOptions: vi.fn().mockResolvedValue({
        body: { data: { jobId: 'job-inst-2' } },
      }),
      stopJobWithOptions: vi.fn().mockResolvedValue({
        body: { success: true },
      }),
    }

    const flinkClient = new PrivateFlinkClient(
      {
        accessKeyId: 'ak',
        accessKeySecret: 'sk',
        ignoreSSL: true,
        organizationId: 'org-9',
        flink: {
          engine: 'ververica',
          endpoint: 'ververica.apsara.local',
          defaultWorkspace: 'ws-prod',
          defaultNamespace: 'ns-order',
        },
      },
      { vvp: mockVvp as never },
    )

    const listRes = await flinkClient.listJobs({ status: 'RUNNING' })
    expect(listRes).toMatchObject({ data: { deployments: [{ deploymentId: 'dep-1' }] } })
    expect(mockVvp.listDeploymentsWithOptions.mock.calls[0][0]).toBe('ns-order')
    expect(mockVvp.listDeploymentsWithOptions.mock.calls[0][2].workspace).toBe('ws-prod')

    const detail = await flinkClient.getJob({ jobId: 'dep-1', includeInstances: true })
    expect(detail).toMatchObject({
      deployment: { data: { deploymentId: 'dep-1' } },
      instances: { data: { jobs: [{ jobId: 'job-inst-1' }] } },
    })

    const sqlValid = await flinkClient.validateSql({
      statement: 'INSERT INTO sink SELECT * FROM src;',
    })
    expect(sqlValid).toMatchObject({ data: { validationResult: 'VALID' } })

    await flinkClient.startJob({ jobId: 'dep-1', restoreStrategy: 'LATEST_SAVEPOINT' })
    expect(mockVvp.startJobWithOptions.mock.calls[0][1].body.restoreStrategy.kind).toBe(
      'LATEST_SAVEPOINT',
    )

    await flinkClient.stopJob({ jobId: 'job-inst-1' })
    expect(mockVvp.stopJobWithOptions.mock.calls[0][2].body.stopStrategy).toBe(
      'STOP_WITH_SAVEPOINT',
    )
  })

  it('handles FOAS 2018-11-11 in both ROA and RPC gateway styles', async () => {
    const mockFoas = {
      doROARequest: vi.fn().mockResolvedValue({
        body: { Jobs: [{ JobName: 'foas_stream_1' }] },
      }),
      doROARequestWithForm: vi.fn().mockResolvedValue({
        body: { JobName: 'foas_stream_new' },
      }),
      doRPCRequest: vi.fn().mockResolvedValue({
        body: { Jobs: [{ JobName: 'foas_rpc_job' }] },
      }),
    }

    const roaConfig = {
      accessKeyId: 'ak',
      accessKeySecret: 'sk',
      flink: {
        engine: 'foas' as const,
        endpoint: 'foas.apsara.local',
        defaultNamespace: 'realtime_proj',
        foasStyle: 'ROA' as const,
      },
    }
    expect(resolveFlinkConfig(roaConfig, {}).engine).toBe('foas')

    const roaClient = new PrivateFlinkClient(roaConfig, { foas: mockFoas as never })
    const roaJobs = await roaClient.listJobs({})
    expect(roaJobs).toEqual({ Jobs: [{ JobName: 'foas_stream_1' }] })
    expect(mockFoas.doROARequest.mock.calls[0][0]).toBe('ListJob')
    expect(mockFoas.doROARequest.mock.calls[0][5]).toBe('/api/v2/projects/realtime_proj/jobs')

    await roaClient.createJob({
      name: 'foas_stream_new',
      sqlScript: 'INSERT INTO t2 SELECT * FROM t1;',
    })
    expect(mockFoas.doROARequestWithForm.mock.calls[0][0]).toBe('CreateJob')

    const rpcClient = new PrivateFlinkClient(
      {
        ...roaConfig,
        flink: { ...roaConfig.flink, foasStyle: 'RPC' },
      },
      { foas: mockFoas as never },
    )
    const rpcJobs = await rpcClient.listJobs({})
    expect(rpcJobs).toEqual({ Jobs: [{ JobName: 'foas_rpc_job' }] })
    expect(mockFoas.doRPCRequest.mock.calls[0][0]).toBe('ListJob')
    expect(mockFoas.doRPCRequest.mock.calls[0][1]).toBe('2018-11-11')
  })
})

describe('Cordis Runtime Integration (Tools + Bundled Skill)', () => {
  it('registers all 22 tools and bundled SKILL.md into real Cordis Context, and executes tools end-to-end', async () => {
    const ctx = new Context()
    await ctx.plugin(SystemPromptService)
    await ctx.plugin(ToolRegistry)
    await ctx.plugin(SkillService)

    const fakeDw = {
      listProjects: vi.fn().mockResolvedValue({
        projects: [{ projectId: 42, projectIdentifier: 'apsara_dw' }],
      }),
    } as unknown as PrivateDataWorksClient

    const fakeFlink = {
      listJobs: vi.fn().mockResolvedValue({
        deployments: [{ deploymentId: 'd-001', name: 'etl_stream' }],
      }),
    } as unknown as PrivateFlinkClient

    const pluginFiber = await ctx.plugin(
      {
        name: plugin.name,
        inject: plugin.inject,
        apply(innerCtx) {
          registerDataWorksCapabilities(
            innerCtx,
            {
              accessKeyId: 'ak',
              accessKeySecret: 'sk',
            },
            {
              dataworksClient: fakeDw,
              flinkClient: fakeFlink,
            },
          )
        },
      },
    )

    const schemas = ctx.tools.schemas()
    expect(schemas.length).toBe(22)
    const toolNames = schemas.map((s) => s.name)
    expect(toolNames).toContain('dataworks_list_projects')
    expect(toolNames).toContain('dataworks_get_meta_table_lineage')
    expect(toolNames).toContain('dataworks_create_file')
    expect(toolNames).toContain('dataworks_deploy_file')
    expect(toolNames).toContain('flink_list_jobs')
    expect(toolNames).toContain('flink_validate_sql')
    expect(toolNames).toContain('flink_stop_job')

    // Verify bundled skill registration
    const skillDef = await ctx.skills.get(BUNDLED_SKILL_NAME)
    expect(skillDef).toBeDefined()
    expect(skillDef?.name).toBe('dataworks-private-cloud')
    expect(skillDef?.content).toContain('2020-05-18')
    expect(skillDef?.content).toContain('dataworks_get_meta_table_lineage')

    // Verify read-only tools are parallel-safe while mutating tools are exclusive
    expect(
      ctx.tools.executionMode({
        callId: 'call_mode_1' as CallId,
        name: 'dataworks_list_projects',
        arguments: {},
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'parallel' })
    expect(
      ctx.tools.executionMode({
        callId: 'call_mode_2' as CallId,
        name: 'dataworks_deploy_file',
        arguments: { fileId: 100 },
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'exclusive' })

    // Execute a registered tool through the real DSH ToolRegistry pipeline
    const execResult = await ctx.tools.execute({
      callId: 'call_test_1' as CallId,
      name: 'dataworks_list_projects',
      arguments: { pageNumber: 1, pageSize: 10 },
      signal: new AbortController().signal,
    })
    expect(execResult.isError).toBe(false)
    expect(JSON.stringify(execResult.content)).toContain('apsara_dw')

    // Disposing the plugin fiber cleanly removes registered tools and skill
    await pluginFiber.dispose()
    expect(ctx.tools.schemas().length).toBe(0)
    expect(await ctx.skills.get(BUNDLED_SKILL_NAME)).toBeUndefined()
  })

  it('respects enabledModules toggle to selectively mount subsets of tools', async () => {
    const ctx = new Context()
    await ctx.plugin(SystemPromptService)
    await ctx.plugin(ToolRegistry)

    await ctx.plugin({
      name: 'dsh-plugin-dataworks-subset',
      inject: ['tools'],
      apply(innerCtx) {
        registerDataWorksCapabilities(innerCtx, {
          enabledModules: {
            metadata: true,
            datastudio: false,
            flink: false,
          },
        })
      },
    })

    const names = ctx.tools.schemas().map((s) => s.name)
    expect(names.length).toBe(7)
    expect(names.every((n) => n.startsWith('dataworks_'))).toBe(true)
    expect(names).not.toContain('dataworks_create_file')
    expect(names).not.toContain('flink_list_jobs')
  })
})
