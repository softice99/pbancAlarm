import { DEFAULT_CRON, normalizeCron } from "./cron";

export type FieldKind = "every" | "step" | "list" | "weekdays" | "weekend";

export type ScheduleField = {
  kind: FieldKind;
  step: number;
  values: number[];
};

export type ScheduleForm = {
  autoPoll: boolean;
  minute: ScheduleField;
  hour: ScheduleField;
  day: ScheduleField;
  month: ScheduleField;
  dow: ScheduleField;
};

export const PRESETS = [
  { label: "매시간 05분 단위", cron: "*/5 * * * *" },
  { label: "10분 단위", cron: "*/10 * * * *" },
  { label: "30분 단위", cron: "*/30 * * * *" },
  { label: "매시 05분", cron: "5 * * * *" },
  { label: "한 시간마다", cron: "0 * * * *" },
] as const;

const DOW_KO = ["일", "월", "화", "수", "목", "금", "토"];

export function defaultSchedule(autoPoll = true): ScheduleForm {
  return {
    autoPoll,
    minute: { kind: "list", step: 1, values: [0] },
    hour: { kind: "every", step: 1, values: [] },
    day: { kind: "every", step: 1, values: [] },
    month: { kind: "every", step: 1, values: [] },
    dow: { kind: "every", step: 1, values: [] },
  };
}

function parseOne(field: string): ScheduleField {
  if (field === "*") return { kind: "every", step: 1, values: [] };
  if (field === "1-5") return { kind: "weekdays", step: 1, values: [1, 2, 3, 4, 5] };
  if (field === "0,6" || field === "6,0") return { kind: "weekend", step: 1, values: [0, 6] };
  const step = field.match(/^\*\/(\d+)$/);
  if (step) return { kind: "step", step: Number(step[1]), values: [] };
  const nums = field.split(",").map((n) => Number(n));
  if (nums.every((n) => Number.isInteger(n))) {
    return { kind: "list", step: 1, values: [...new Set(nums)].sort((a, b) => a - b) };
  }
  return { kind: "every", step: 1, values: [] };
}

export function cronToForm(cron: string, autoPoll: boolean): ScheduleForm {
  const expr = normalizeCron(cron) ?? DEFAULT_CRON;
  const [minute, hour, day, month, dow] = expr.split(" ");
  return {
    autoPoll,
    minute: parseOne(minute),
    hour: parseOne(hour),
    day: parseOne(day),
    month: parseOne(month),
    dow: parseOne(dow),
  };
}

function emit(field: ScheduleField): string {
  if (field.kind === "every") return "*";
  if (field.kind === "step") return `*/${Math.max(1, field.step)}`;
  if (field.kind === "weekdays") return "1-5";
  if (field.kind === "weekend") return "0,6";
  if (!field.values.length) return "*";
  return [...new Set(field.values)].sort((a, b) => a - b).join(",");
}

export function formToCron(form: ScheduleForm): string {
  let minute = form.minute;
  if (form.hour.kind === "step" && minute.kind === "every") {
    minute = { kind: "list", step: 1, values: [0] };
  }
  const expr = `${emit(minute)} ${emit(form.hour)} ${emit(form.day)} ${emit(form.month)} ${emit(form.dow)}`;
  return normalizeCron(expr) ?? DEFAULT_CRON;
}

function padMin(n: number) {
  return String(n).padStart(2, "0");
}

function clock(hour: number, minute: number) {
  return `${hour}시 ${padMin(minute)}분`;
}

function listText(values: number[], unit: string, names?: string[]) {
  if (!values.length) return `지정 ${unit}`;
  if (names) return values.map((v) => names[v] ?? v).join("·");
  return values.join("·") + unit;
}

export function describeCron(cron: string, autoPoll = true): string {
  if (!autoPoll) return "자동 조회 끔";
  const expr = normalizeCron(cron);
  if (!expr) return "주기 없음";
  const [min, hour, dom, mon, dow] = expr.split(" ");
  const restStar = hour === "*" && dom === "*" && mon === "*" && dow === "*";

  if (min === "0" && restStar) return "한 시간마다";
  if (min === "*" && restStar) return "1분 단위";
  const minStep = min.match(/^\*\/(\d+)$/);
  if (minStep && restStar) {
    const n = Number(minStep[1]);
    if (n === 5) return "매시간 05분 단위";
    return `${n}분 단위`;
  }
  if (/^\d+$/.test(min) && restStar) return `매시 ${padMin(Number(min))}분`;

  const hourStep = hour.match(/^\*\/(\d+)$/);
  if (min === "0" && hourStep && dom === "*" && mon === "*" && dow === "*") {
    const n = Number(hourStep[1]);
    return n <= 1 ? "한 시간마다" : `${n}시간마다`;
  }

  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === "*" && mon === "*") {
    const time = clock(Number(hour), Number(min));
    if (dow === "*") return `매일 ${time}`;
    if (dow === "1-5") return `평일 ${time}`;
    if (dow === "0,6" || dow === "6,0") return `주말 ${time}`;
  }

  const form = cronToForm(expr, true);
  const bits: string[] = [];
  if (form.minute.kind === "step") {
    bits.push(form.minute.step === 5 ? "매시간 05분 단위" : `${form.minute.step}분 단위`);
  }
  else if (form.minute.kind === "list" && form.minute.values.length === 1 && form.hour.kind === "every") {
    bits.push(`매시 ${padMin(form.minute.values[0])}분`);
  } else if (form.minute.kind === "list") bits.push(`분 ${form.minute.values.map(padMin).join("·")}`);
  else if (form.minute.kind !== "every") bits.push("지정 분");

  if (form.hour.kind === "step") bits.push(`${form.hour.step}시간마다`);
  else if (form.hour.kind === "list") bits.push(`${listText(form.hour.values, "시")}시`);

  if (form.day.kind === "list") bits.push(`${listText(form.day.values, "일")}일`);
  if (form.month.kind === "list") bits.push(`${listText(form.month.values, "월")}월`);
  if (form.dow.kind === "weekdays") bits.push("평일");
  else if (form.dow.kind === "weekend") bits.push("주말");
  else if (form.dow.kind === "list") bits.push(listText(form.dow.values, "", DOW_KO));

  return bits.join(" · ") || "지정 주기";
}
