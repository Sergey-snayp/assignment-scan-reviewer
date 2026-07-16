export interface CodeContext {
  symbolName?: string;
  code: string;
  imports: string[];
  calls: string[];
}
