import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const sourcePath = path.resolve('src/data/projects.ts')
const source = fs.readFileSync(sourcePath, 'utf8')
const ast = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)

function literal(node) {
  if (!node) return ''
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
  if (ts.isNumericLiteral(node)) return Number(node.text)
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal)
  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.PropertyAccessExpression
      && node.expression.name.text === 'split') {
    const target = node.expression.expression
    const separator = node.arguments[0] ? literal(node.arguments[0]) : ','
    return String(literal(target)).split(separator)
  }
  return ''
}

const arrays = new Map()
for (const statement of ast.statements) {
  if (!ts.isVariableStatement(statement)) continue
  for (const declaration of statement.declarationList.declarations) {
    const name = declaration.name.getText(ast)
    if (!['initialFeaturedProjects', 'additionalProjects'].includes(name)
        || !declaration.initializer || !ts.isArrayLiteralExpression(declaration.initializer)) continue
    const records = declaration.initializer.elements.filter(ts.isObjectLiteralExpression).map((object) => {
      const record = {}
      for (const property of object.properties) {
        if (!ts.isPropertyAssignment(property)) continue
        record[property.name.getText(ast).replace(/^['"]|['"]$/g, '')] = literal(property.initializer)
      }
      return record
    })
    arrays.set(name, records)
  }
}
const unique = new Map()
for (const project of [...(arrays.get('initialFeaturedProjects') ?? []), ...(arrays.get('additionalProjects') ?? [])]) {
  if (project.fullName && !unique.has(project.fullName)) unique.set(project.fullName, project)
}
const projects = [...unique.values()].filter((project) => project.fullName !== 'obsidianmd/obsidian-releases')
if (projects.length !== 88) throw new Error(`Expected 88 unique projects, got ${projects.length}`)

const html = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char])
const base = fs.readFileSync(path.resolve('dist/client/index.html'), 'utf8')
const appRoot = (project) => `
<main class="site-shell" style="max-width:900px;margin:0 auto;padding:40px 24px">
  <nav><a href="/">← 返回开源发现</a></nav>
  <article style="padding:32px 0">
    <p>${html(project.category)} · ${html(project.language)}</p>
    <h1>${html(project.name)}</h1>
    <p>${html(project.fullName)}</p>
    <p>${html(project.summary)}</p>
    <h2>项目用途与特点</h2><p>${html(project.summary)}</p>
    <h2>项目标签</h2><p>${html((project.tags ?? []).join(' · '))}</p>
    <h2>许可证提示</h2><p>${html(project.license)}：${html(project.licenseNote)}</p>
    <p>许可证信息请以原仓库当前 LICENSE 文件及相关依赖许可为准。</p>
    <p><a href="${html(project.url)}" rel="noopener noreferrer">访问 GitHub 原始仓库 ↗</a></p>
  </article>
</main>`
const sitemapEntries = [
  '  <url><loc>https://no996noicu.com/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>',
]
for (const project of projects) {
  const url = `https://no996noicu.com/projects/${project.fullName}/`
  const title = `${project.name}：用途介绍、项目特点与开源地址 - 开源发现`
  const description = String(project.summary ?? '').slice(0, 150)
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SoftwareSourceCode',
    name: project.name,
    description,
    codeRepository: project.url,
    programmingLanguage: project.language,
    license: project.license,
    url,
  })
  let page = base
    .replace(/<title>.*?<\/title>/s, `<title>${html(title)}</title>`)
    .replace(/<meta\b(?=[^>]*\bname="description")[^>]*>/i, `<meta name="description" content="${html(description)}" />`)
    .replace(/<link\b(?=[^>]*\brel="canonical")[^>]*>/i, `<link rel="canonical" href="${html(url)}" />`)
    .replace('</head>', `<meta property="og:title" content="${html(title)}" /><meta property="og:description" content="${html(description)}" /><meta property="og:url" content="${html(url)}" /><script type="application/ld+json">${jsonLd}</script></head>`)
    .replace('<div id="app"></div>', `<div id="app">${appRoot(project)}</div>`)
  const destination = path.resolve('dist/client/projects', project.fullName, 'index.html')
  fs.mkdirSync(path.dirname(destination), { recursive: true })
  fs.writeFileSync(destination, page)
  sitemapEntries.push(`  <url><loc>${html(url)}</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>`)
}
const sitemapPath = path.resolve('dist/client/sitemap.xml')
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries.join('\n')}\n</urlset>\n`
const sitemapCount = (sitemapXml.match(/<url>/g) ?? []).length
if (!sitemapXml.trimStart().startsWith('<?xml') || sitemapCount !== 89) {
  throw new Error(`Invalid sitemap output: expected 89 URLs, got ${sitemapCount}`)
}
fs.writeFileSync(sitemapPath, sitemapXml)

const samplePage = fs.readFileSync(path.resolve('dist/client/projects/openclaw/openclaw/index.html'), 'utf8')
if (!/<meta\b(?=[^>]*\bname="description")[^>]*>/i.test(samplePage)
    || !/<link\b(?=[^>]*\brel="canonical")[^>]*>/i.test(samplePage)) {
  throw new Error('Prerendered project page is missing SEO description or canonical metadata')
}
console.log(`Prerendered ${projects.length} project pages; sitemap has ${sitemapCount} URLs`)
console.log(`Sitemap output: ${sitemapPath} (${Buffer.byteLength(sitemapXml)} bytes)`)
