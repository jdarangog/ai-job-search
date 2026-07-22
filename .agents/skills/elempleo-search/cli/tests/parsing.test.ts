import { test, expect, describe } from "bun:test"
import { runCLI, parseJSON } from "./helpers"
import { parseJobCards, parseJobDetail, titleMatches, normalizeText, isAllowedUrl } from "../src/helpers"
import { buildUrl } from "../src/commands/search"

// Live-network tests are opt-in: they hit www.elempleo.com and would fail
// offline / in CI. Run them with `RUN_NETWORK_TESTS=1 bun test`.
const RUN_NETWORK = !!process.env.RUN_NETWORK_TESTS

describe("unit — buildUrl (feed model)", () => {
  test("default latest feed", () => {
    expect(buildUrl("", 1)).toBe("https://www.elempleo.com/co/ofertas-empleo/")
  })
  test("city feed + page", () => {
    expect(buildUrl("medellin", 2)).toBe(
      "https://www.elempleo.com/co/ofertas-empleo/medellin?PageIndex=2",
    )
  })
  test("remote feed", () => {
    expect(buildUrl("trabajo-teletrabajo", 1)).toBe(
      "https://www.elempleo.com/co/ofertas-empleo/trabajo-teletrabajo",
    )
  })
})

describe("unit — titleMatches", () => {
  test("accent/case-insensitive, all tokens required", () => {
    expect(titleMatches("Ingeniero Mecánico Junior", "ingeniero")).toBe(true)
    expect(titleMatches("Ingeniero Mecánico", "ingeniero mecanico")).toBe(true)
    expect(titleMatches("Asesor Comercial", "ingeniero")).toBe(false)
    expect(normalizeText("Bogotá")).toBe("bogota")
  })
})

describe("unit — isAllowedUrl", () => {
  test("accepts on-domain http(s) URLs", () => {
    expect(isAllowedUrl("https://www.elempleo.com/co/ofertas-trabajo/x-1234567")).toBe(true)
    expect(isAllowedUrl("https://elempleo.com/algo")).toBe(true)
  })
  test("rejects off-domain, look-alike and non-http URLs", () => {
    expect(isAllowedUrl("https://evil.com/co/ofertas-trabajo/x")).toBe(false)
    expect(isAllowedUrl("https://www.elempleo.com.evil.com/x")).toBe(false)
    expect(isAllowedUrl("https://notelempleo.com/x")).toBe(false)
    expect(isAllowedUrl("javascript:alert(1)")).toBe(false)
    expect(isAllowedUrl("not a url")).toBe(false)
  })
})

describe("unit — parseJobCards", () => {
  test("returns [] on empty/garbage html", () => {
    expect(parseJobCards("")).toEqual([])
    expect(parseJobCards("<html><body>nothing</body></html>")).toEqual([])
  })
  test("parses a ga4 card", () => {
    const html =
      'x class="col-md-12 result-item mb-3" ' +
      'data-url="/co/ofertas-trabajo/ingeniero-mecanico-bogota-123456789" ' +
      'data-ga4-offerdata="{&quot;id&quot;:123456789,&quot;title&quot;:&quot;Ingeniero Mec&#225;nico&quot;,' +
      '&quot;company&quot;:&quot;ACME SAS&quot;,&quot;location&quot;:&quot;Bogot&#225;&quot;,&quot;salary&quot;:&quot;$3 a $4 millones&quot;}" ' +
      '<span class="js-offer-date mi-etiqueta"><i class="fa fa-clock-o"></i> Hoy</span>'
    const cards = parseJobCards(html)
    expect(cards.length).toBe(1)
    expect(cards[0].id).toBe("123456789")
    expect(cards[0].title).toBe("Ingeniero Mecánico")
    expect(cards[0].company).toBe("ACME SAS")
    expect(cards[0].location).toBe("Bogotá")
    expect(cards[0].salary).toBe("$3 a $4 millones")
    expect(cards[0].url).toContain("elempleo.com")
    expect(cards[0].date).toBe("Hoy")
  })
})

// A trimmed detail page: header fields, a description block, and trailing
// keyword/related chrome that must NOT bleed into the extracted body.
const DETAIL_FIXTURE = `<html><body>
<h1 class="fs-1 js-offer-title">Ingeniero Biom&#233;dico</h1>
<span class="tag js-company-name">Cl&#237;nica XYZ</span>
<span class="js-joboffer-city">Medell&#237;n, Antioquia</span>
<span class="js-joboffer-salary">$4.000.000 - $5.000.000</span>
<div class="description-block e-container-keywords"><p>Descripci&#243;n del cargo Responsable del mantenimiento preventivo y correctivo de equipos m&#233;dicos, garantizando disponibilidad y seguridad del paciente.</p><p>Requisitos: ingenier&#237;a biom&#233;dica y 1 a&#241;o de experiencia.</p>Palabras clave: biomedico, mantenimiento</div>
<div class="offer-data-additional">campos ocultos</div>
</body></html>`

describe("unit — parseJobDetail", () => {
  test("extracts fields and a chrome-trimmed description", () => {
    const job = parseJobDetail(DETAIL_FIXTURE, "1234567", "https://www.elempleo.com/x")
    expect(job.title).toBe("Ingeniero Biomédico")
    expect(job.company).toBe("Clínica XYZ")
    expect(job.location).toBe("Medellín, Antioquia")
    expect(job.salary).toBe("$4.000.000 - $5.000.000")
    // Body is kept, with no stray leading ">" and the "Descripción del cargo"
    // label stripped, so it starts at the real first word.
    expect(job.description).toMatch(/^Responsable/)
    expect(job.description).not.toContain("Descripción del cargo")
    expect(job.description).toContain("mantenimiento")
    expect(job.description).toContain("Requisitos")
    // …while the keyword chrome and hidden-field section are trimmed off.
    expect(job.description).not.toContain("Palabras clave")
    expect(job.description).not.toContain("campos ocultos")
  })
})

describe("cli — errors", () => {
  test("bad --page exits 1", async () => {
    const r = await runCLI(["search", "--page", "abc"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })
  test("unknown command exits 1", async () => {
    const r = await runCLI(["frobnicate"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_CMD")
  })
  test("detail rejects an off-domain URL without fetching (exit 1, BAD_ID)", async () => {
    const r = await runCLI(["detail", "https://evil.example.com/co/ofertas-trabajo/oferta-1234567"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ID")
  })
})

describe.skipIf(!RUN_NETWORK)("cli — live feed (network)", () => {
  test("remote feed returns ≥1 result with non-null id/title/url", async () => {
    const r = await runCLI(["search", "--remote", "--limit", "5", "--format", "json"])
    expect(r.exitCode).toBe(0)
    const data = parseJSON<{ results: Array<{ id: string; title: string; url: string }> }>(r)
    expect(data.results.length).toBeGreaterThan(0)
    const first = data.results[0]
    expect(first.id).toBeTruthy()
    expect(first.title).toBeTruthy()
    expect(first.url).toContain("elempleo.com")
  }, 30000)
})
