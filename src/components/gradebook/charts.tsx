import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { useGradebook } from "@/lib/gradebook/context";
import {
  studentResult,
  overallAverage,
  distribution,
  subjectAverage,
} from "@/lib/gradebook/calculations";
const chartColors = [
  "var(--chart-primary)",
  "var(--chart-secondary)",
  "var(--pink-foreground)",
  "var(--peach-foreground)",
  "var(--blue-foreground)",
  "var(--yellow-foreground)",
];
function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value?: number | string; name?: string }>;
  label?: string | number;
}) {
  return active && payload?.length ? (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      {payload.map((p, i) => (
        <p key={i} className="mt-1 text-muted-foreground">
          {p.name}: {typeof p.value === "number" ? p.value.toFixed(1) : p.value}
        </p>
      ))}
    </div>
  ) : null;
}
export function PerformanceChart() {
  const { data } = useGradebook();
  const average = overallAverage(data);
  const values = data.students
    .filter((s) => studentResult(s).average !== null)
    .map((s) => ({ name: s.name.split(" ")[0], average: studentResult(s).average }));
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={values} margin={{ top: 5, right: 14, bottom: 0, left: -20 }}>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 5" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 9, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            tickMargin={12}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tick={{ fontSize: 9, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}%`}
          />
          <Tooltip content={<ChartTooltip />} />
          {average !== null && (
            <ReferenceLine y={average} stroke="var(--chart-secondary)" strokeDasharray="5 5" />
          )}
          <Area
            type="monotone"
            dataKey="average"
            name="Average score (%)"
            stroke="var(--chart-primary)"
            strokeWidth={2.5}
            fill="var(--lavender)"
            fillOpacity={0.7}
            dot={{ r: 3, fill: "var(--card)", strokeWidth: 2 }}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function DistributionChart() {
  const { data } = useGradebook();
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={distribution(data)} margin={{ left: -25, right: 20, top: 10, bottom: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 5" vertical={false} />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            tickMargin={10}
          />
          <YAxis
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
          />
          <Tooltip content={<ChartTooltip />} cursor={false} />
          <Bar
            dataKey="students"
            name="Students"
            radius={[5, 5, 0, 0]}
            maxBarSize={48}
            isAnimationActive={false}
          >
            {distribution(data).map((item, i) => (
              <Cell key={item.name} fill={chartColors[i]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function SubjectComparisonChart() {
  const { data } = useGradebook();
  const values = data.subjects.map((s) => ({
    name: s.name === "Computer Science" ? "Computing" : s.name,
    average: subjectAverage(data, s.id),
  }));
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={values} margin={{ left: -24, right: 16, top: 10, bottom: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 5" vertical={false} />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 8, fill: "var(--muted-foreground)" }}
            tickMargin={10}
            interval={0}
          />
          <YAxis
            domain={[0, 100]}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 9, fill: "var(--muted-foreground)" }}
          />
          <Tooltip content={<ChartTooltip />} cursor={false} />
          <Bar
            dataKey="average"
            name="Average (%)"
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
            isAnimationActive={false}
          >
            {values.map((v, i) => (
              <Cell key={v.name} fill={chartColors[i % chartColors.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
