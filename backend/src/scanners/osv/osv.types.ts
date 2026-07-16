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
  aliases?: string[];
  summary?: string;
  details?: string;
  severity?: Array<{ type: string; score: string }>;
  database_specific?: Record<string, unknown>;
  affected?: OsvAffected[];
}

export interface OsvAffected {
  package?: {
    name: string;
    ecosystem: string;
  };
  ranges?: OsvRange[];
}

export interface OsvRange {
  events?: Array<{ introduced?: string; fixed?: string }>;
}
