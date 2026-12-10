"use client";

import {
  PRESETS,
  cronToForm,
  describeCron,
  formToCron,
  type ScheduleField,
  type ScheduleForm,
} from "@/lib/schedule";

const MINUTE_STEPS = [1, 2, 5, 10, 15, 20, 30];
const HOUR_STEPS = [1, 2, 3, 4, 6, 12];
const DOW_LABELS = ["일", "월", "화", "수", "목", "금", "토"];
const MONTH_LABELS = ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월"];

type Props = {
  value: ScheduleForm;
  onChange: (next: ScheduleForm) => void;
};

function toggleValue(values: number[], n: number) {
  return values.includes(n) ? values.filter((v) => v !== n) : [...values, n].sort((a, b) => a - b);
}

function FieldRadios({
  legend,
  kinds,
  field,
  onChange,
  stepOptions,
  list,
}: {
  legend: string;
  kinds: { id: ScheduleField["kind"]; label: string }[];
  field: ScheduleField;
  onChange: (next: ScheduleField) => void;
  stepOptions?: number[];
  list?: { value: number; label: string }[];
}) {
  return (
    <fieldset className="cron-field">
      <legend>{legend}</legend>
      <div className="cron-kinds">
        {kinds.map((k) => (
          <label key={k.id}>
            <input
              type="radio"
              checked={field.kind === k.id}
              onChange={() => onChange({ ...field, kind: k.id })}
            />
            {k.label}
          </label>
        ))}
      </div>
      {field.kind === "step" && stepOptions ? (
        <select
          value={field.step}
          onChange={(e) => onChange({ ...field, step: Number(e.target.value) })}
        >
          {stepOptions.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      ) : null}
      {field.kind === "list" && list ? (
        <div className="cron-grid">
          {list.map((item) => (
            <label key={item.value}>
              <input
                type="checkbox"
                checked={field.values.includes(item.value)}
                onChange={() => onChange({ ...field, values: toggleValue(field.values, item.value) })}
              />
              {item.label}
            </label>
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}

export function ScheduleFields({ value, onChange }: Props) {
  const cron = formToCron(value);
  const set = <K extends keyof ScheduleForm>(key: K, next: ScheduleForm[K]) => {
    onChange({ ...value, [key]: next });
  };

  return (
    <div className="schedule">
      <label className="toggle">
        <input
          type="checkbox"
          checked={value.autoPoll}
          onChange={(e) => set("autoPoll", e.target.checked)}
        />
        자동 조회
      </label>
      <p className="hint">자주 쓰는 주기</p>
      <div className="cron-presets">
        {PRESETS.map((p) => (
          <button
            key={p.cron}
            type="button"
            className={cron === p.cron && value.autoPoll ? "preset on" : "preset"}
            onClick={() => onChange(cronToForm(p.cron, true))}
          >
            {p.label}
          </button>
        ))}
      </div>
      <FieldRadios
        legend="분"
        field={value.minute}
        onChange={(minute) => set("minute", minute)}
        kinds={[
          { id: "every", label: "매분" },
          { id: "step", label: "n분마다" },
          { id: "list", label: "지정" },
        ]}
        stepOptions={MINUTE_STEPS}
        list={Array.from({ length: 60 }, (_, i) => ({ value: i, label: String(i).padStart(2, "0") }))}
      />
      <FieldRadios
        legend="시"
        field={value.hour}
        onChange={(hour) => set("hour", hour)}
        kinds={[
          { id: "every", label: "매시" },
          { id: "step", label: "n시간마다" },
          { id: "list", label: "지정" },
        ]}
        stepOptions={HOUR_STEPS}
        list={Array.from({ length: 24 }, (_, i) => ({ value: i, label: `${i}시` }))}
      />
      <FieldRadios
        legend="일"
        field={value.day}
        onChange={(day) => set("day", day)}
        kinds={[
          { id: "every", label: "매일" },
          { id: "list", label: "지정" },
        ]}
        list={Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))}
      />
      <FieldRadios
        legend="월"
        field={value.month}
        onChange={(month) => set("month", month)}
        kinds={[
          { id: "every", label: "매월" },
          { id: "list", label: "지정" },
        ]}
        list={MONTH_LABELS.map((label, i) => ({ value: i + 1, label }))}
      />
      <FieldRadios
        legend="요일"
        field={value.dow}
        onChange={(dow) => set("dow", dow)}
        kinds={[
          { id: "every", label: "매일" },
          { id: "weekdays", label: "평일" },
          { id: "weekend", label: "주말" },
          { id: "list", label: "지정" },
        ]}
        list={DOW_LABELS.map((label, i) => ({ value: i, label }))}
      />
      <p className="hint ok">지금은 {describeCron(cron, value.autoPoll)}</p>
    </div>
  );
}
