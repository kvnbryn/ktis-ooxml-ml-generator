export type KtisClassLabel =
  | "Judul Bab"
  | "Sub-bab"
  | "Sub-sub-bab"
  | "Paragraf Isi"
  | "Caption"
  | "Daftar Pustaka";

export type CorrectionType =
  | "TYPO"
  | "TIDAK_BAKU"
  | "MORFOSINTAKSIS"
  | "REAL_WORD_ERROR"
  | "ISTILAH_ASING";

export interface ExtractedImage {
  rId: string;
  target: string;
  fileName: string;
  ext: string;
  dataBase64: string;
  widthEmu: number;
  heightEmu: number;
}

export interface ExtractedTableData {
  rows: string[][];
  colCount: number;
}

export interface ExtractedBlock {
  index: number;
  text: string;
  styleId: string;
  isBold: boolean;
  isCenter: boolean;
  italicWords: string[];
  hasImage: boolean;
  imageRefIds: string[];
  hasTable: boolean;
  tableData?: ExtractedTableData;
  fontNames: string[];
  fontSizesPt: number[];
  lineSpacings: number[];
}

export interface AuditCheckItem {
  parameter: string;
  expected: string;
  observed: string;
  passed: boolean;
}

export interface DocumentAuditReport {
  complianceScore: number;
  paperSizeObserved: string;
  marginsCmObserved: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
  hasRomanArabicSplit: boolean;
  primaryFontObserved: string;
  primarySizePtObserved: number | null;
  primaryLineSpacingObserved: number | null;
  totalBlocks: number;
  totalImages: number;
  totalTables: number;
  checks: AuditCheckItem[];
}

export interface ExtractionResult {
  blocks: ExtractedBlock[];
  images: ExtractedImage[];
  audit: DocumentAuditReport;
}

export interface CorrectionCandidate {
  word: string;
  distance: number;
  bigramProb: number;
}

export interface CorrectionSuggestion {
  id: string;
  blockIndex: number;
  type: CorrectionType;
  original: string;
  suggestion: string;
  start: number;
  end: number;
  reason: string;
  confidence: number;
  candidates: CorrectionCandidate[];
  accepted: boolean;
}

export interface ClassProbability {
  label: KtisClassLabel;
  prob: number;
}

export interface XmlFeatureBreakdown {
  wordCount: number;
  capsRatio: number;
  isBold: boolean;
  isCenter: boolean;
}

export interface ReviewedBlock {
  index: number;
  text: string;
  predictedLabel: KtisClassLabel;
  selectedLabel: KtisClassLabel;
  confidence: number;
  classProbs?: ClassProbability[];
  xmlFeatures?: XmlFeatureBreakdown;
  isBold: boolean;
  isCenter: boolean;
  hasImage: boolean;
  imageRefIds: string[];
  hasTable?: boolean;
  tableData?: ExtractedTableData;
}

export interface ThesisMetadata {
  judul: string;
  bentuk: string;
  namaMahasiswa: string;
  nim: string;
  programStudi: string;
  jurusan: string;
  pembimbing1: string;
  nipPembimbing1: string;
  pembimbing2: string;
  nipPembimbing2: string;
  abstrakId: string;
  kataKunciId: string;
  abstrakEn: string;
  kataKunciEn: string;
  tahun: string;
}

export interface AcademicIssueItem {
  category: "STRUKTUR_BAB" | "NOMOR_CAPTION" | "SITASI" | "KALIMAT_PANJANG";
  severity: "warning" | "ok";
  title: string;
  detail: string;
  blockIndex?: number;
}

export interface AcademicAuditReport {
  missingChapters: string[];
  unmatchedCitations: string[];
  longSentencesCount: number;
  captionSequenceOk: boolean;
  items: AcademicIssueItem[];
}

export interface LayoutValidationResult {
  parameter: string;
  standard: string;
  status: "SESUAI" | "PERLU_PERIKSA";
  detail: string;
}

export interface InjectionOutput {
  buffer: Buffer;
  layoutChecks: LayoutValidationResult[];
  injectedBlocksCount: number;
  injectedImagesCount: number;
  injectedTablesCount: number;
  italicTagsApplied: number;
  textFixesApplied: number;
}
