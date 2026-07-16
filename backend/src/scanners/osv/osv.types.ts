export interface OsvOutput {
  results: OsvResult[];
}

export interface OsvResult {
  source: {
    path: string;
    type: string;
  };
  packages: OsvPackage[];
}

export interface OsvPackage {
  package: {
    name: string;
    version: string;
    ecosystem: string;
  };
  vulnerabilities: OsvVulnerability[];
}

export interface OsvVulnerability {
  id: string;
  summary: string;
  detail: string;
  aliases: string[];
  severity: Array<{ type: string; score: string }>;
  affected: Array<{
    ranges: Array<{
      events: Array<{ introduced?: string; fixed?: string }>;
    }>;
  }>;
}
