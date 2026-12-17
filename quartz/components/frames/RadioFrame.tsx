import { PageFrame, PageFrameProps } from "./types"
import { htmlToJsx } from "../../util/jsx"
import { FilePath } from "../../util/path"
import fs from "fs"
import path from "path"

/**
 * "radio" frame: a single-column, monospace layout with a receiver-style theme.
 *
 *  - every page: name (+ optional callsign tag), a "~/path" crumb, a row of small links,
 * *  - home page (content/index.md): intro (the markdown body), a "now" list, and
 *    auto-populated lists of the newest pages under content/<folder>/ (notes, posts)
 *  - every other page: title, date + [tags], then the normal page body
 *
 * Everything the home page shows is read from the frontmatter of content/index.md
 * (name, callsign, links, now, sections). Styling lives in quartz/styles/custom.scss.
 */

type Meta = Record<string, any>

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const DEFAULT_SECTIONS = [
  { folder: "notes", limit: 5 },
  { folder: "posts", limit: 10 },
  { folder: "projects", limit: 5 },
]

const FOOTER_LINKS: [string, string][] = [
  ["GitHub", "https://github.com/henryw03"],
  ["Built with Quartz", "https://quartz.jzhao.xyz"],
]

function parseDate(v: unknown): { sort: number; label: string } | undefined {
  let y: number, m: number, d: number
  if (v instanceof Date) {
    y = v.getUTCFullYear()
    m = v.getUTCMonth() + 1
    d = v.getUTCDate()
  } else if (typeof v === "string") {
    const mm = v.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!mm) return undefined
    y = Number(mm[1])
    m = Number(mm[2])
    d = Number(mm[3])
  } else {
    return undefined
  }
  return { sort: y * 10000 + m * 100 + d, label: MONTHS[m - 1] + " " + String(d).padStart(2, "0") + ", " + y }
}

function tagsOf(fm: Meta | undefined): string[] {
  const t = fm?.tags
  if (Array.isArray(t)) return t.map(String)
  if (typeof t === "string") return t.split(",").map((s) => s.trim()).filter(Boolean)
  return []
}

// ---- projects: progress = checked tasks / all tasks -----------------------------------------
// The checklist is read from the project's markdown file (build time, Node). Only items after a
// "# tasks" heading are counted if that heading exists, otherwise every "- [ ]" / "- [x]" item.
// Frontmatter `progress: 0-100` overrides the computed value.

type Progress = { pct: number; done: number; total: number }

function readProgress(fm: Meta | undefined, filePath: unknown): Progress {
  let done = 0
  let total = 0
  try {
    let text = fs.readFileSync(path.resolve(String(filePath)), "utf8").replace(/\r\n/g, "\n")
    text = text.replace(/^---\n[\s\S]*?\n---\n/, "").replace(/```[\s\S]*?```/g, "")
    const m = text.match(/^#{1,6}[ \t]+tasks[ \t]*$/im)
    if (m && m.index !== undefined) text = text.slice(m.index + m[0].length)
    for (const line of text.matchAll(/^[ \t]*[-*+][ \t]+\[( |x|X)\]/gm)) {
      total++
      if (line[1] !== " ") done++
    }
  } catch {
    // unreadable file: no tasks
  }
  let pct = total > 0 ? Math.round((done / total) * 100) : 0
  if (fm?.progress !== undefined && fm.progress !== null) {
    const n = Number(String(fm.progress).replace("%", ""))
    if (Number.isFinite(n)) pct = Math.max(0, Math.min(100, Math.round(n)))
  }
  return { pct, done, total }
}

/** chunky block bar: [██████░░░░] 60%  (cells are CSS blocks, so filled and empty are identical in size) */
function Bar({ pct, cells, small }: { pct: number; cells: number; small?: boolean }) {
  let f = Math.round((pct / 100) * cells)
  if (pct > 0 && f === 0) f = 1
  if (pct < 100 && f === cells) f = cells - 1
  return (
    <span
      class={"rx-bar" + (small ? " rx-bar-sm" : "")}
      role="img"
      aria-label={"progress " + pct + "%"}
      style={"--n:" + cells + ";--f:" + f}
    >
      <span class="rx-br">[</span>
      <span class="rx-cells" aria-hidden="true">
        {Array.from({ length: cells }, (_, i) => (
          <i class={i < f ? "on" : ""} style={"--i:" + i} />
        ))}
        {f < cells && <b class="rx-cursor" />}
      </span>
      <span class="rx-br">]</span>
      <span class="rx-pct">{pct}%</span>
    </span>
  )
}

function StatusTag({ status }: { status: string }) {
  if (!status) return null
  return (
    <span class="rx-tags">
      <span class="rx-br">[</span>
      <span class="rx-state">{status}</span>
      <span class="rx-br">]</span>
    </span>
  )
}

function projectRows(allFiles: any[], limit?: number) {
  return allFiles
    .filter((f) => {
      const s = f.slug as string
      return s.startsWith("projects/") && !s.endsWith("/index") && f.frontmatter?.title
    })
    .map((f) => ({
      slug: f.slug as string,
      title: String(f.frontmatter.title),
      status: f.frontmatter.status ? String(f.frontmatter.status) : "",
      date: parseDate(f.frontmatter.date),
      prog: readProgress(f.frontmatter, f.filePath),
    }))
    .sort((a, b) => (b.date?.sort ?? 0) - (a.date?.sort ?? 0))
    .slice(0, limit ?? 100)
}

/** list rows show no bar: "archived" (status: archived), "completed" (100%), otherwise "55%" */
function listLabel(status: string, pct: number): string {
  if (status.trim().toLowerCase() === "archived") return "archived"
  return pct >= 100 ? "completed" : pct + "%"
}

function ProjectList({ items }: { items: ReturnType<typeof projectRows> }) {
  return (
    <ul class="rx-entries rx-projects">
      {items.map((p) => (
        <li>
          <div>
            <a href={"/" + p.slug} class="rx-entry-title internal">
              {p.title}
            </a>{" "}
            <StatusTag status={p.status} />
          </div>
          <span class="rx-entry-date">{listLabel(p.status, p.prog.pct)}</span>
        </li>
      ))}
    </ul>
  )
}

function normSlug(s: string): string {
  return s.replace(/#.*$/, "").replace(/\/index$/, "").replace(/^index$/, "")
}

function Tags({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null
  return (
    <span class="rx-tags">
      <span class="rx-br">[</span>
      {tags.map((tag, i) => (
        <>
          {i > 0 && <span class="rx-br">, </span>}
          <a href={"/tags/" + tag} class="rx-tag internal">
            {tag}
          </a>
        </>
      ))}
      <span class="rx-br">]</span>
    </span>
  )
}

export const RadioFrame: PageFrame = {
  name: "radio",
  render({ componentData, pageBody: Content }: PageFrameProps) {
    const { fileData, allFiles, cfg, tree } = componentData
    const slug = (fileData.slug ?? "index") as string
    const isHome = slug === "index"
    const home: Meta = (allFiles.find((f) => f.slug === "index")?.frontmatter ?? {}) as Meta
    const name: string = home.name ?? cfg.pageTitle
    const callsign: string = home.callsign ? String(home.callsign).trim() : ""
    const links: Record<string, string> = home.links ?? {}
    const crumb = isHome ? "~" : "~/" + slug.replace(/\/index$/, "")

    const header = (
      <header class="rx-head">
        <div class="rx-top">
          <span class="rx-id">
            <a href="/" class="rx-name">
              {name}
            </a>
            {callsign && (
              <a href="/radio" class="rx-callsign">
                Radio Callsign: {callsign}
              </a>
            )}
          </span>
          <span class="rx-path">{crumb}</span>
        </div>
        <nav class="rx-nav">
          {Object.entries(links).map(([label, href]) => (
            <a href={String(href)}>{label}</a>
          ))}
        </nav>
      </header>
    )

    let main
    if (isHome) {
      const now: Meta[] = Array.isArray(home.now) ? home.now : []
      const sections: { folder: string; limit?: number }[] = Array.isArray(home.sections)
        ? home.sections
        : DEFAULT_SECTIONS

      const lists = sections.map(({ folder, limit }) => {
        if (folder === "projects") {
          const rows = projectRows(allFiles, limit ?? 10)
          if (rows.length === 0) return null
          return (
            <section class="rx-block">
              <div class="rx-block-head">
                <h2>
                  <span class="rx-marker">#</span> projects
                </h2>
                <a class="rx-block-link" href="/projects/">
                  ~/projects
                </a>
              </div>
              <ProjectList items={rows} />
              <a href="/projects/" class="rx-more">
                all projects &rarr;
              </a>
            </section>
          )
        }
        const items = allFiles
          .filter((f) => {
            const s = f.slug as string
            return s.startsWith(folder + "/") && !s.endsWith("/index") && f.frontmatter?.title
          })
          .map((f) => ({
            slug: f.slug as string,
            title: String(f.frontmatter!.title),
            tags: tagsOf(f.frontmatter as Meta),
            date: parseDate((f.frontmatter as Meta).date),
          }))
          .sort((a, b) => (b.date?.sort ?? 0) - (a.date?.sort ?? 0))
          .slice(0, limit ?? 10)
        if (items.length === 0) return null
        return (
          <section class="rx-block">
            <div class="rx-block-head">
              <h2>
                <span class="rx-marker">#</span> {folder}
              </h2>
              <a class="rx-block-link" href={"/" + folder + "/"}>
                ~/{folder}
              </a>
            </div>
            <ul class="rx-entries">
              {items.map((item) => (
                <li>
                  <div>
                    <a href={"/" + item.slug} class="rx-entry-title internal">
                      {item.title}
                    </a>{" "}
                    <Tags tags={item.tags} />
                  </div>
                  {item.date && <span class="rx-entry-date">{item.date.label}</span>}
                </li>
              ))}
            </ul>
            <a href={"/" + folder + "/"} class="rx-more">
              all {folder} &rarr;
            </a>
          </section>
        )
      })

      main = (
        <div class="rx-home">
          <div class="rx-col">
            <div class="rx-intro">{htmlToJsx(fileData.filePath as FilePath, tree)}</div>
            {now.length > 0 && (
              <section class="rx-block">
                <div class="rx-block-head">
                  <h2>
                    <span class="rx-marker">#</span> now
                  </h2>
                  <a class="rx-block-link" href="/now">
                    ~/now
                  </a>
                </div>
                <ul class="rx-status">
                  {now.map((n) => (
                    <li>
                      <span class="rx-key">{n.label}</span>{" "}
                      {n.url ? <a href={String(n.url)}>{n.text}</a> : <span>{n.text}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {lists}
          </div>
        </div>
      )
    } else {
      const fm = (fileData.frontmatter ?? {}) as Meta
      const title = fm.title ?? slug.replace(/\/index$/, "").split("/").pop()
      const date = parseDate(fm.date)
      const tags = tagsOf(fm)
      const isProject = slug.startsWith("projects/") && !slug.endsWith("/index") && !!fm.status
      const prog = isProject ? readProgress(fm, fileData.filePath) : undefined
      const isProjectsIndex = slug === "projects/index"
      const backlinks = allFiles
        .filter(
          (f) =>
            f.slug !== fileData.slug &&
            slug !== "404" &&
            ((f as any).links ?? []).some((l: string) => normSlug(String(l)) === normSlug(slug)),
        )
        .map((f) => ({
          slug: f.slug as string,
          title: String(f.frontmatter?.title ?? f.slug),
          date: parseDate((f.frontmatter as Meta | undefined)?.date),
        }))
      main = (
        <div class="rx-page">
          <h1 class="rx-title">{title}</h1>
          {isProject && prog && (
            <div class="rx-progress">
              {prog.pct < 100 && <Bar pct={prog.pct} cells={20} />}
              <span class="rx-state-line">
                {prog.pct >= 100 && <span class="rx-state">completed</span>}
                <span class="rx-state">{String(fm.status)}</span>
                {prog.total > 0 && (
                  <span class="rx-count">
                    {prog.done}/{prog.total} tasks
                  </span>
                )}
              </span>
            </div>
          )}
          {(date || tags.length > 0) && (
            <div class="rx-meta">
              {date && <span>{date.label}</span>}
              <Tags tags={tags} />
            </div>
          )}
          {isProjectsIndex ? (
            <div class="rx-extra">
              <ProjectList items={projectRows(allFiles)} />
            </div>
          ) : (
            <Content {...componentData} />
          )}
          {backlinks.length > 0 && (
            <div class="rx-extra rx-linked">
              <section class="rx-block">
                <div class="rx-block-head">
                  <h2>
                    <span class="rx-marker">#</span> linked from
                  </h2>
                </div>
                <ul class="rx-entries">
                  {backlinks.map((b) => (
                    <li>
                      <div>
                        <a href={"/" + b.slug} class="rx-entry-title internal">
                          {b.title}
                        </a>
                      </div>
                      {b.date && <span class="rx-entry-date">{b.date.label}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>
      )
    }

    return (
      <div class="center radio">
        {header}
        <main class="rx-main">{main}</main>
        <footer class="rx-foot">
          <p>
            <span class="rx-73">73</span> · © 2026 {name}
          </p>
          <ul>
            {FOOTER_LINKS.map(([label, href]) => (
              <li>
                <a href={href}>{label}</a>
              </li>
            ))}
          </ul>
        </footer>
      </div>
    )
  },
}
