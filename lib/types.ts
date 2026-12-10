export const BSNS_DIVS = [
  { id: "servc", label: "용역" },
  { id: "cnstwk", label: "공사" },
  { id: "thng", label: "물품" },
  { id: "frgcpt", label: "외자" },
  { id: "etc", label: "기타" },
] as const;

export type BsnsDiv = (typeof BSNS_DIVS)[number]["id"];

export const REGION_OPTIONS = [
  { code: "", label: "전체" },
  { code: "00", label: "전국" },
  { code: "11", label: "서울" },
  { code: "26", label: "부산" },
  { code: "27", label: "대구" },
  { code: "28", label: "인천" },
  { code: "29", label: "광주" },
  { code: "30", label: "대전" },
  { code: "31", label: "울산" },
  { code: "36", label: "세종" },
  { code: "41", label: "경기" },
  { code: "51", label: "강원" },
  { code: "43", label: "충북" },
  { code: "44", label: "충남" },
  { code: "52", label: "전북" },
  { code: "46", label: "전남" },
  { code: "47", label: "경북" },
  { code: "48", label: "경남" },
  { code: "50", label: "제주" },
] as const;

export type Filters = {
  bsnsDivs: BsnsDiv[];
  bidNtceNm: string;
  inqryDiv: "1" | "2";
  bgn: string;
  end: string;
  ntceInsttNm: string;
  dminsttNm: string;
  presmptPrceBgn: string;
  presmptPrceEnd: string;
  indstrytyCd: string;
  indstrytyNm: string;
  prtcptLmtRgnCd: string;
  bidClseExcpYn: boolean;
  excludeCancel: boolean;
  bidMethdNm: string;
  cntrctCnclsMthdNm: string;
  autoPoll: boolean;
  pollCron: string;
};

export type Notice = {
  key: string;
  bsnsDiv: BsnsDiv;
  bsnsDivNm: string;
  bidNtceNo: string;
  bidNtceOrd: string;
  bidNtceNm: string;
  ntceKindNm: string;
  reNtceYn: string;
  bidNtceDt: string;
  bidBeginDt: string;
  bidClseDt: string;
  opengDt: string;
  ntceInsttNm: string;
  dminsttNm: string;
  presmptPrce: string;
  bdgtAmt: string;
  bidMethdNm: string;
  cntrctCnclsMthdNm: string;
  prtcptLmtRgnNm: string;
  bidNtceDtlUrl: string;
};

export type FetchError = {
  bsnsDiv: BsnsDiv;
  message: string;
};

export type MailNotify = {
  sent: number;
  ok: boolean;
  message: string;
};

export type BatchStatus = {
  enabled: boolean;
  lastAt: string | null;
  message: string;
};

export type SmtpPreview = {
  host: string;
  port: string;
  user: string;
  from: string;
  passSet: boolean;
  resendSet: boolean;
  via: "resend" | "smtp" | "none";
};

export type NoticesResponse = {
  sample: boolean;
  fetchedAt: string;
  items: Notice[];
  totalCount: number;
  truncated: boolean;
  errors: FetchError[];
  mail?: MailNotify;
};
