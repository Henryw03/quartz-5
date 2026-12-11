import { PageFrame, PageFrameProps } from "./types"
import { htmlToJsx } from "../../util/jsx"
import { FilePath } from "../../util/path"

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
            {callsign && <span class="rx-callsign">{callsign}</span>}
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
      main = (
        <div class="rx-page">
          <h1 class="rx-title">{title}</h1>
          {(date || tags.length > 0) && (
            <div class="rx-meta">
              {date && <span>{date.label}</span>}
              <Tags tags={tags} />
            </div>
          )}
          <Content {...componentData} />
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
