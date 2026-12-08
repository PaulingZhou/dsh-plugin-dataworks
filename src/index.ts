import type { Context } from '@deepseek-ai/cordis'
import '@deepseek-ai/dsh-skill'
import '@deepseek-ai/dsh-tools'
import { PrivateDataWorksClient } from './clients/dataworks-client.js'
import { PrivateFlinkClient } from './clients/flink-client.js'
import { Config } from './config.js'
import { loadBundledDataWorksSkill } from './skill.js'
import { createDataStudioTools } from './tools/datastudio-tools.js'
import { createFlinkTools } from './tools/flink-tools.js'
import { createMetadataTools } from './tools/metadata-tools.js'

export { Config } from './config.js'
export type {
  EnabledModulesConfig,
  FlinkConfig,
  FlinkEngineType,
  FoasApiStyle,
  HttpProtocol,
  ResolvedDataWorksConfig,
  ResolvedFlinkConfig,
} from './config.js'
export { PrivateDataWorksClient } from './clients/dataworks-client.js'
export { PrivateFlinkClient } from './clients/flink-client.js'
export { BUNDLED_SKILL_NAME, loadBundledDataWorksSkill } from './skill.js'
export { createDataStudioTools } from './tools/datastudio-tools.js'
export { createFlinkTools } from './tools/flink-tools.js'
export { createMetadataTools } from './tools/metadata-tools.js'

export const name = 'dsh-plugin-dataworks'

export const inject = ['tools']

export interface PluginClientOverrides {
  dataworksClient?: PrivateDataWorksClient
  flinkClient?: PrivateFlinkClient
}

export function registerDataWorksCapabilities(
  ctx: Context,
  config: Config = {},
  overrides?: PluginClientOverrides,
): void {
  const modules = {
    metadata: config.enabledModules?.metadata ?? true,
    datastudio: config.enabledModules?.datastudio ?? true,
    flink: config.enabledModules?.flink ?? true,
  }

  const dwClient = overrides?.dataworksClient ?? new PrivateDataWorksClient(config)
  const flinkClient = overrides?.flinkClient ?? new PrivateFlinkClient(config)

  if (modules.metadata) {
    for (const tool of createMetadataTools(dwClient)) {
      ctx.tools.register(tool)
    }
  }

  if (modules.datastudio) {
    for (const tool of createDataStudioTools(dwClient)) {
      ctx.tools.register(tool)
    }
  }

  if (modules.flink) {
    for (const tool of createFlinkTools(flinkClient)) {
      ctx.tools.register(tool)
    }
  }

  // Conditionally register bundled SKILL.md whenever DSH's `skills` service is active
  ctx.inject(['skills'], (skillCtx) => {
    const skill = loadBundledDataWorksSkill()
    skillCtx.skills.register(skill)
  })
}

export function apply(ctx: Context, config: Config = {}): void {
  registerDataWorksCapabilities(ctx, config)
}

export default {
  name,
  inject,
  Config,
  apply,
}
