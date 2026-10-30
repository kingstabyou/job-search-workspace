// Local fixture career site for offline tests of the three strategies:
//   /api/jobs?q=&offset=   JSON search API (json-api)
//   /spa?q=                page whose script loads /api/jobs and renders cards (intercept)
//   /static?q=&offset=     server-rendered job rows with pagination (dom)
//   /posting/:id           posting with schema.org JobPosting JSON-LD (detail)
//   /plain/:id             posting without JSON-LD (detail page-text fallback)

const JOBS = [
  { id: 101, name: "Senior Software Engineer, Payments", city: "Toronto, ON", posted: "2026-10-15", path: "/posting/101" },
  { id: 102, name: "Backend Developer (Java)", city: "Edmonton, AB", posted: "2026-10-10", path: "/posting/102" },
  { id: 103, name: "Software Engineer - Contract", city: "Vancouver, BC", posted: "2026-10-12", path: "/posting/103" },
  { id: 104, name: "Software Engineer", city: "London, UK", posted: "2026-10-14", path: "/posting/104" },
  { id: 105, name: "Product Designer", city: "Montreal, QC", posted: "2026-10-01", path: "/posting/105" },
  { id: 106, name: "Platform Engineer", city: "Ottawa, ON", posted: "2026-08-01", path: "/posting/106" },
]

function search(q: string, offset: number, size: number) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hits = JOBS.filter((j) => words.every((w) => j.name.toLowerCase().includes(w)))
  return { total: hits.length, items: hits.slice(offset, offset + size) }
}

export function startFixtureServer() {
  return Bun.serve({
    port: 0,
    fetch(req) {
      const u = new URL(req.url)
      const q = u.searchParams.get("q") ?? ""
      const offset = Number(u.searchParams.get("offset") ?? 0)
      if (u.pathname === "/api/jobs") {
        return Response.json({ data: search(q, offset, 2) })
      }
      if (u.pathname === "/spa") {
        return new Response(
          `<!doctype html><html><body><ul id="list"></ul><script>
            fetch('/api/jobs?q=' + encodeURIComponent(${JSON.stringify(q)}) + '&offset=0').then(r => r.json()).then(d => {
              document.getElementById('list').innerHTML = d.data.items.map(j => '<li class="job"><a href="' + j.path + '">' + j.name + '</a></li>').join('')
            })
          </script></body></html>`,
          { headers: { "content-type": "text/html" } },
        )
      }
      if (u.pathname === "/static") {
        const { items, total } = search(q, offset, 2)
        const rows = items
          .map((j) => `<tr class="data-row"><td><a class="title" href="${j.path}">${j.name}</a></td><td class="loc">${j.city}</td><td class="date">${j.posted}</td></tr>`)
          .join("")
        const empty = total === 0 ? `<p class="no-results">No jobs found</p>` : ""
        return new Response(`<!doctype html><html><body><table>${rows}</table>${empty}</body></html>`, { headers: { "content-type": "text/html" } })
      }
      const posting = u.pathname.match(/^\/posting\/(\d+)$/)
      if (posting) {
        const j = JOBS.find((x) => x.id === Number(posting[1]))
        if (!j) return new Response("not found", { status: 404 })
        const ld = {
          "@context": "https://schema.org",
          "@type": "JobPosting",
          title: j.name,
          datePosted: j.posted,
          employmentType: "FULL_TIME",
          hiringOrganization: { "@type": "Organization", name: "Fixture Corp" },
          jobLocation: { "@type": "Place", address: { addressLocality: j.city.split(",")[0], addressRegion: "ON", addressCountry: "CA" } },
          description: "<p>Build services in Java.</p><p>Candidates must be legally entitled to work in Canada. We do not offer visa sponsorship.</p>",
        }
        return new Response(
          `<!doctype html><html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><h1>${j.name}</h1></body></html>`,
          { headers: { "content-type": "text/html" } },
        )
      }
      if (u.pathname === "/blocked") {
        // Shape of a Cloudflare interstitial: what a protected career site serves a headless browser.
        return new Response(`<!doctype html><html><head><title>Just a moment...</title></head><body>Checking your browser</body></html>`, {
          status: 403,
          headers: { "content-type": "text/html" },
        })
      }
      if (u.pathname.startsWith("/plain/")) {
        return new Response(
          `<!doctype html><html><head><title>Data Engineer | Fixture Corp</title></head><body><nav>Menu</nav><main><h1>Job details</h1><p>Data Engineer in Edmonton.</p><p>Open to candidates who require a work permit.</p></main></body></html>`,
          { headers: { "content-type": "text/html" } },
        )
      }
      return new Response("not found", { status: 404 })
    },
  })
}
