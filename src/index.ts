import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-openbrewerydb-breweries";
const VERSION = "0.1.0";
const SUBJECT_KIND = "openbrewerydb.brewery";
const DEFAULT_API_URL = "https://api.openbrewerydb.org/v1";
const DEFAULT_QUERY = "san diego";

interface Config {
  apiUrl: string;
  query: string;
  localQuery?: string;
  limit: number;
}

interface Brewery {
  id?: string;
  name?: string;
  brewery_type?: string;
  address_1?: string | null;
  address_2?: string | null;
  address_3?: string | null;
  street?: string | null;
  city?: string;
  state?: string;
  state_province?: string;
  postal_code?: string;
  country?: string;
  longitude?: string | null;
  latitude?: string | null;
  phone?: string | null;
  website_url?: string | null;
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("OPENBREWERYDB_API_URL"), DEFAULT_API_URL),
    query: optionalEnv("OPENBREWERYDB_QUERY") ?? DEFAULT_QUERY,
    localQuery: optionalEnv("OPENBREWERYDB_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("OPENBREWERYDB_LIMIT"), 25, 100),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function normalizeLabelValue(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "unknown";
}

function breweryId(record: Brewery): string {
  return record.id ?? "";
}

function brewerySubjectId(id: string): string {
  return `${SUBJECT_KIND}:${encodePart(id)}`;
}

function parseBrewerySubjectId(id: string): string {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const value = decodePart(raw).trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new Error(`expected id '${SUBJECT_KIND}:<brewery-id>', got '${id}'`);
  return value;
}

function breweryName(record: Brewery): string {
  return record.name ?? breweryId(record);
}

function breweryType(record: Brewery): string {
  return normalizeLabelValue(record.brewery_type ?? "brewery");
}

function cityStateCountry(record: Brewery): string {
  return [record.city, record.state_province ?? record.state, record.country].filter(Boolean).join(", ");
}

function addressFromRecord(record: Brewery): string | undefined {
  return record.address_1 ?? record.street ?? undefined;
}

function nativeStatus(record: Brewery): string {
  return breweryType(record);
}

function statusFromRecord(record: Brewery): SubjectStatus {
  if (!breweryId(record) || !record.name) return "ready";
  if (breweryType(record) === "closed") return "cancelled";
  return "done";
}

function priorityFromRecord(record: Brewery): number {
  const type = breweryType(record);
  if (type === "closed" || type === "planning") return 4;
  return 3;
}

function labelsFromRecord(record: Brewery): string[] {
  const labels = new Set<string>(["openbrewerydb", "open-brewery-db", "brewery", nativeStatus(record)]);
  if (record.brewery_type) labels.add(`type:${normalizeLabelValue(record.brewery_type)}`);
  if (record.city) labels.add(`city:${normalizeLabelValue(record.city)}`);
  if (record.state_province ?? record.state) labels.add(`state:${normalizeLabelValue(record.state_province ?? record.state ?? "")}`);
  if (record.country) labels.add(`country:${normalizeLabelValue(record.country)}`);
  if (record.website_url) labels.add("website");
  return [...labels];
}

function subjectFromRecord(_config: Config, record: Brewery, fetchedAt = new Date().toISOString()): Subject {
  const id = breweryId(record);
  return {
    id: brewerySubjectId(id),
    kind: SUBJECT_KIND,
    title: breweryName(record),
    description: [`${breweryType(record)} brewery`, cityStateCountry(record), addressFromRecord(record)].filter(Boolean).join(" | "),
    status: statusFromRecord(record),
    created_at: fetchedAt,
    updated_at: fetchedAt,
    labels: labelsFromRecord(record),
    assignee: record.city ?? record.state_province ?? record.state ?? record.country,
    url: record.website_url ?? undefined,
    native_status: nativeStatus(record),
    priority: priorityFromRecord(record),
    custom: {
      brewery_id: id,
      brewery_type: record.brewery_type,
      address: addressFromRecord(record),
      city: record.city,
      state: record.state_province ?? record.state,
      postal_code: record.postal_code,
      country: record.country,
      longitude: record.longitude,
      latitude: record.latitude,
      phone: record.phone,
      website_url: record.website_url,
      raw: record,
    },
  };
}

function recordsFromSearchResponse(response: Brewery[]): Brewery[] {
  return response;
}

function matchesConfiguredFilters(config: Config, record: Brewery): boolean {
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    breweryId(record),
    breweryName(record),
    record.brewery_type,
    addressFromRecord(record),
    record.city,
    record.state_province,
    record.state,
    record.postal_code,
    record.country,
    record.phone,
    record.website_url,
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, record: Brewery, params: SubjectListParams): boolean {
  if (!breweryId(record) || !matchesConfiguredFilters(config, record)) return false;
  const subject = subjectFromRecord(config, record);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

class OpenBreweryDbClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, configure?: (url: URL) => void): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    configure?.(url);
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`Open Brewery DB API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async list(): Promise<Brewery[]> {
    const response = await this.requestJson<Brewery[]>("/breweries/search", (url) => {
      url.searchParams.set("query", this.config.query);
      url.searchParams.set("per_page", String(this.config.limit));
    });
    return recordsFromSearchResponse(response);
  }

  async get(id: string): Promise<Brewery> {
    return this.requestJson<Brewery>(`/breweries/${encodePart(id)}`);
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: OpenBreweryDbClient; config: Config } | null = null;
  const runtime = (): { client: OpenBreweryDbClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new OpenBreweryDbClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.list();
      return {
        subjects: records.filter((record) => matchesFilters(config, record, params)).map((record) => subjectFromRecord(config, record)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      return subjectFromRecord(config, await client.get(parseBrewerySubjectId(params.id)));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["micro", "nano", "regional", "brewpub", "large", "planning", "bar", "contract", "proprietor", "closed", "brewery"],
        status_dispatch_hints: [{ native_status: "micro", status: "done" }],
        custom_fields: ["brewery_id", "brewery_type", "address", "city", "state", "postal_code", "country", "longitude", "latitude", "phone", "website_url", "raw"],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.list();
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  OpenBreweryDbClient,
  addressFromRecord,
  breweryId,
  breweryName,
  brewerySubjectId,
  breweryType,
  cityStateCountry,
  labelsFromRecord,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseBrewerySubjectId,
  priorityFromRecord,
  recordsFromSearchResponse,
  statusFromRecord,
  subjectFromRecord,
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "Open Brewery DB breweries subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "OPENBREWERYDB_QUERY", description: `Optional Open Brewery DB search query. Defaults to ${DEFAULT_QUERY}.`, required: false },
    { name: "OPENBREWERYDB_API_URL", description: `Optional Open Brewery DB API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "OPENBREWERYDB_LOCAL_QUERY", description: "Optional local text query applied to breweries after fetch.", required: false },
    { name: "OPENBREWERYDB_LIMIT", description: "Optional maximum brewery count from 1 to 100. Defaults to 25.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
