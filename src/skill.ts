import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { SkillRegistration } from '@deepseek-ai/dsh-skill'

export const BUNDLED_SKILL_NAME = 'dataworks-private-cloud'

function stripYamlFrontmatter(rawMarkdown: string): {
  description?: string
  body: string
} {
  const match = rawMarkdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) {
    return { body: rawMarkdown.trim() }
  }
  const frontmatter = match[1]
  const body = match[2].trim()
  const descLine = frontmatter
    .split(/\r?\n/)
    .find((line) => line.trim().startsWith('description:'))
  const description = descLine
    ? descLine.replace(/^description:\s*/, '').trim().replace(/^['"]|['"]$/g, '')
    : undefined

  return { description, body }
}

export function loadBundledDataWorksSkill(): SkillRegistration {
  const currentDir = dirname(fileURLToPath(import.meta.url))
  const skillDir = resolve(currentDir, '../skills/dataworks-private-cloud')
  const skillFilePath = resolve(skillDir, 'SKILL.md')
  const raw = readFileSync(skillFilePath, 'utf8')
  const { description, body } = stripYamlFrontmatter(raw)

  return {
    name: BUNDLED_SKILL_NAME,
    description:
      description ||
      '阿里云私有云/专有云 DataWorks (2020-05-18) 空间元数据、血缘、DataStudio 节点开发与实时计算 Flink (VVP / FOAS) 操作规范。',
    whenToUse:
      '当用户需要浏览或查询 DataWorks 项目空间、MaxCompute/EMR 表结构与上下游血缘、开发/修改/提交/发布 DataStudio 节点代码、或管理独立实时计算 Flink 流作业时加载。',
    source: 'bundled',
    provider: 'dsh-plugin-dataworks',
    content: body,
    path: skillFilePath,
    resourceBase: {
      kind: 'directory',
      path: skillDir,
    },
  }
}
