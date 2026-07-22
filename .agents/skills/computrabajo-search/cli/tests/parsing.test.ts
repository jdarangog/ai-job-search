import { test, expect, describe } from "bun:test"
import { runCLI, parseJSON } from "./helpers"
import {
  slugify,
  jobageToPubdate,
  parseJobCards,
  parseJobDetail,
  isAllowedUrl,
} from "../src/helpers"
import { buildUrl } from "../src/commands/search"

// Live-network tests are opt-in: they hit co.computrabajo.com and would fail
// offline / in CI. Run them with `RUN_NETWORK_TESTS=1 bun test`.
const RUN_NETWORK = !!process.env.RUN_NETWORK_TESTS

describe("unit — slugify", () => {
  test("lowercases, strips accents and spaces", () => {
    expect(slugify("Ingeniero Mecánico")).toBe("ingeniero-mecanico")
    expect(slugify("Medellín")).toBe("medellin")
    expect(slugify("Diseño CAD / FEA")).toBe("diseno-cad-fea")
  })
})

describe("unit — jobageToPubdate", () => {
  test("snaps to supported buckets", () => {
    expect(jobageToPubdate(1)).toBe("1")
    expect(jobageToPubdate(14)).toBe("15")
    expect(jobageToPubdate(60)).toBe("30")
    expect(jobageToPubdate(9999)).toBeNull()
  })
})

describe("unit — buildUrl", () => {
  test("query only", () => {
    expect(buildUrl({ query: "ingeniero mecanico", jobage: 9999, page: 1, format: "json" })).toBe(
      "https://co.computrabajo.com/trabajo-de-ingeniero-mecanico",
    )
  })
  test("query + location + jobage + page", () => {
    expect(
      buildUrl({ query: "ingeniero biomedico", location: "Bogota", jobage: 15, page: 2, format: "json" }),
    ).toBe("https://co.computrabajo.com/trabajo-de-ingeniero-biomedico-en-bogota?pubdate=15&p=2")
  })
})

describe("unit — isAllowedUrl", () => {
  test("accepts on-domain http(s) URLs", () => {
    expect(
      isAllowedUrl("https://co.computrabajo.com/ofertas-de-trabajo/x-a1b2c3d4e5f60789ab"),
    ).toBe(true)
    expect(isAllowedUrl("https://www.computrabajo.com/algo")).toBe(true)
  })
  test("rejects off-domain, look-alike and non-http URLs", () => {
    expect(isAllowedUrl("https://evil.com/ofertas-de-trabajo/x")).toBe(false)
    expect(isAllowedUrl("https://co.computrabajo.com.attacker.com/x")).toBe(false)
    expect(isAllowedUrl("https://notcomputrabajo.com/x")).toBe(false)
    expect(isAllowedUrl("file:///etc/passwd")).toBe(false)
    expect(isAllowedUrl("not a url")).toBe(false)
  })
})

// A trimmed but structurally faithful two-card search page: one named employer
// with a disclosed salary, one confidential offer (star-rating prefix, no salary).
const SEARCH_FIXTURE = `<html><body>
<article class="box_offer" data-id="a1b2c3d4e5f60789ab">
  <h2><a class="js-o-link fc_base" href="/ofertas-de-trabajo/oferta-de-ingeniero-mecanico-en-bogota-a1b2c3d4e5f60789ab">Ingeniero Mec&#225;nico</a></h2>
  <p class="dFlex vm_fx fs16 fc_base mt5"><a href="/empresas/acme-sas-12345">ACME SAS</a></p>
  <p class="fs16 fc_base mt5"><span class="mr10">Bogot&#225;, Cundinamarca</span></p>
  <p class="fs13 fc_aux mt5">Hace 2 d&#237;as</p>
  <span class="salary dIB"><span class="i_salary"></span>$2.000.000 - $3.000.000</span>
</article>
<article class="box_offer js-o-container" data-id="ffee112233445566778899">
  <h2><a class="js-o-link" href="https://co.computrabajo.com/ofertas-de-trabajo/oferta-de-analista-de-datos-ffee112233445566778899#hl">Analista de Datos</a></h2>
  <p class="dFlex vm_fx fs16 fc_base mt5">4,6 Importante empresa del sector</p>
  <p class="fs16 fc_base mt5"><span class="mr10">Medell&#237;n</span></p>
  <p class="fs13 fc_aux">Ayer</p>
</article>
</body></html>`

describe("unit — parseJobCards", () => {
  test("returns [] on empty/garbage html", () => {
    expect(parseJobCards("")).toEqual([])
    expect(parseJobCards("<html><body>nothing</body></html>")).toEqual([])
  })

  test("parses named-employer and confidential cards from a fixture", () => {
    const cards = parseJobCards(SEARCH_FIXTURE)
    expect(cards.length).toBe(2)

    const [a, b] = cards
    expect(a.id).toBe("a1b2c3d4e5f60789ab")
    expect(a.title).toBe("Ingeniero Mecánico")
    expect(a.company).toBe("ACME SAS")
    expect(a.location).toBe("Bogotá, Cundinamarca")
    expect(a.date).toBe("Hace 2 días")
    expect(a.salary).toBe("$2.000.000 - $3.000.000")
    expect(a.url).toBe(
      "https://co.computrabajo.com/ofertas-de-trabajo/oferta-de-ingeniero-mecanico-en-bogota-a1b2c3d4e5f60789ab",
    )

    // Confidential offer: no /empresas/ anchor, leading star-rating stripped, no salary.
    expect(b.id).toBe("ffee112233445566778899")
    expect(b.title).toBe("Analista de Datos")
    expect(b.company).toBe("Importante empresa del sector")
    expect(b.location).toBe("Medellín")
    expect(b.date).toBe("Ayer")
    expect(b.salary).toBeNull()
    // Absolute on-site URL kept as-is, fragment dropped.
    expect(b.url).toBe(
      "https://co.computrabajo.com/ofertas-de-trabajo/oferta-de-analista-de-datos-ffee112233445566778899",
    )
  })
})

// A trimmed detail page: header, meta tags, a description block, and a
// neighbouring section + trailing UI chrome that must NOT bleed into the body.
const DETAIL_FIXTURE = `<html><body>
<h1 class="fwB fs24 mt20 fc_base">Ingeniero Mec&#225;nico Senior</h1>
<p class="fs16">ACME SAS - Bogot&#225;, Cundinamarca</p>
<span class="tag base mr10">$2.500.000</span>
<span class="tag base mr10">Contrato a t&#233;rmino indefinido</span>
<span class="tag base mr10">Tiempo completo</span>
<div class="box_detail" div-link="oferta"><p>Descripci&#243;n de la oferta Buscamos ingeniero mec&#225;nico para el dise&#241;o de equipos industriales con SolidWorks y an&#225;lisis por elementos finitos.</p><p>Requisitos: t&#237;tulo profesional.</p>Denunciar empleo Comparte esta oferta</div>
<div class="box_detail" div-link="salarios"><p>Salario promedio del cargo</p></div>
</body></html>`

describe("unit — parseJobDetail", () => {
  test("extracts fields, meta tags and a chrome-trimmed description", () => {
    const job = parseJobDetail(DETAIL_FIXTURE, "a1b2c3d4e5f60789ab", "https://co.computrabajo.com/x")
    expect(job.title).toBe("Ingeniero Mecánico Senior")
    expect(job.company).toBe("ACME SAS")
    expect(job.location).toBe("Bogotá, Cundinamarca")
    expect(job.salary).toBe("$2.500.000")
    expect(job.contractType).toContain("Contrato")
    expect(job.workday).toBe("Tiempo completo")
    expect(job.tags.length).toBe(3)
    // Body is kept, with no stray leading ">" and the "Descripción de la oferta"
    // label stripped, so it starts at the real first word.
    expect(job.description).toMatch(/^Buscamos/)
    expect(job.description).not.toContain("Descripción de la oferta")
    expect(job.description).toContain("SolidWorks")
    expect(job.description).toContain("Requisitos")
    // …while trailing UI chrome and the neighbouring section are trimmed off.
    expect(job.description).not.toContain("Denunciar")
    expect(job.description).not.toContain("Salario promedio")
  })
})

describe("cli — errors", () => {
  test("missing --query exits 1 with JSON error on stderr", async () => {
    const r = await runCLI(["search"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("NO_QUERY")
  })
  test("bad --jobage exits 1", async () => {
    const r = await runCLI(["search", "-q", "x", "--jobage", "abc"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })
  test("detail rejects an off-domain URL without fetching (exit 1, BAD_ID)", async () => {
    const r = await runCLI([
      "detail",
      "https://evil.example.com/ofertas-de-trabajo/oferta-a1b2c3d4e5f60789ab",
    ])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ID")
  })
})

describe.skipIf(!RUN_NETWORK)("cli — live search (network)", () => {
  test("returns ≥1 result with non-null id/title/url", async () => {
    const r = await runCLI(["search", "-q", "ingeniero mecanico", "--limit", "5", "--format", "json"])
    expect(r.exitCode).toBe(0)
    const data = parseJSON<{ results: Array<{ id: string; title: string; url: string }> }>(r)
    expect(data.results.length).toBeGreaterThan(0)
    const first = data.results[0]
    expect(first.id).toBeTruthy()
    expect(first.title).toBeTruthy()
    expect(first.url).toContain("co.computrabajo.com")
  }, 30000)
})
